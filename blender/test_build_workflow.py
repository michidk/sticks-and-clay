"""Real Blender smoke test: draft/final failure isolation, hierarchy, rebuild, sprites."""
import asyncio
import json
import os
import pathlib
import tempfile
import unittest
import sys
import zipfile
import hashlib
from PIL import Image
from blender import server

CODE = '''import assetkit as kit
group=kit.root("TestProp")
mat=kit.color_material("Clay",(.3,.4,.2,1))
body=kit.rounded_box("Body",(1,1,1),(0,0,.5),material=mat,owner=group)
hinge=kit.rounded_box("Hinge",(.2,.2,.4),(.6,0,.5),material=mat,owner=group)
kit.pivot(hinge,(.5,0,.3))
kit.socket("socket_grip",(.5,-.2,.4),hinge)
kit.grid_piece(body,(1,1,1))
kit.collider(body,"box")
kit.allow_overlap(body,hinge,"seated hinge")
hinge.rotation_euler.z=0
hinge.keyframe_insert(data_path="rotation_euler",frame=1)
hinge.rotation_euler.z=.5
hinge.keyframe_insert(data_path="rotation_euler",frame=2)
kit.clip("Open",1,2)
orphan=bpy.data.objects.new("socket_orphan",None)
bpy.context.collection.objects.link(orphan);orphan["asset_socket"]=True
finish_asset(material_mode="poly",sprites={"directions":2,"frames":[1,2],"size":32})
'''

@unittest.skipUnless(os.environ.get('BLENDER_BIN'), 'Set BLENDER_BIN for offline Blender smoke test')
class WorkflowTests(unittest.IsolatedAsyncioTestCase):
    async def test_saved_texture_pixels_survive_export_and_bad_normal_retains_last_good(self):
        previous = server.DATA
        with tempfile.TemporaryDirectory() as directory:
            server.DATA = pathlib.Path(directory)
            cap = '12345678-1234-1234-1234-123456789abc'
            (server.DATA / 'capabilities').mkdir()
            (server.DATA / 'capabilities' / f'{cap}.json').write_text(json.dumps({'directory': 'model', 'role': 'builder'}))
            code = '''import assetkit as kit
group=kit.root("TexturedProp")
mat=kit.color_material("Timber")
kit.rounded_box("Body",(1,1,1),(0,0,.5),material=mat,owner=group)
shader=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
for name,color,space in [('Color',(.6,.4,.2,1),'sRGB'),('Normal',(.5,.5,1,1),'Non-Color')]:
    image=bpy.data.images.new(name,width=4,height=4)
    save_texture_image(image,list(color)*16,os.path.join(OUTPUT_DIR,name+'.png'),space)
    texture=mat.node_tree.nodes.new('ShaderNodeTexImage');texture.image=image
    if name=='Normal':
        normal=mat.node_tree.nodes.new('ShaderNodeNormalMap')
        mat.node_tree.links.new(texture.outputs['Color'],normal.inputs['Color'])
        mat.node_tree.links.new(normal.outputs['Normal'],shader.inputs['Normal'])
    else:mat.node_tree.links.new(texture.outputs['Color'],shader.inputs['Base Color'])
finish_asset(material_mode='textured')
'''
            try:
                result = await server.execute_blender_code(cap, code)
                self.assertTrue(result['ok'], result['log'])
                output = server.DATA / 'model/asset.glb'
                original = output.read_bytes()
                from blender.build_artifacts import validate_normal_textures
                from blender.test_texture_validation import extrema
                validate_normal_textures(original, extrema)
                import io
                length = int.from_bytes(original[12:16], 'little')
                document = json.loads(original[20:20 + length])
                texture = document['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']
                image = document['images'][document['textures'][texture]['source']]
                view = document['bufferViews'][image['bufferView']]
                start = 28 + length + view.get('byteOffset', 0)
                with Image.open(io.BytesIO(original[start:start + view['byteLength']])) as image:
                    red, green, blue = image.convert('RGB').getpixel((0, 0))
                    self.assertGreater(red, green)
                    self.assertGreater(green, blue)
                    self.assertGreater(blue, 0)
                broken = code.replace("('Normal',(.5,.5,1,1)", "('Normal',(0,0,0,1)")
                result = await server.execute_blender_code(cap, broken)
                self.assertFalse(result['ok'])
                self.assertTrue(result['lastGoodRetained'])
                self.assertIn('Invalid exported normal map', result['log'])
                self.assertEqual(output.read_bytes(), original)
            finally:
                server.DATA = previous

    async def test_color_only_texture_exports_after_resuming_old_support(self):
        previous = server.DATA
        with tempfile.TemporaryDirectory() as directory:
            server.DATA = pathlib.Path(directory)
            cap = '12345678-1234-1234-1234-123456789abc'
            (server.DATA / 'capabilities').mkdir()
            (server.DATA / 'capabilities' / f'{cap}.json').write_text(json.dumps({'directory': 'model', 'role': 'builder'}))
            try:
                await server.asset_workspace({'capability': cap, 'operation': 'read'})
                support = server.DATA / 'model/build-support/helpers.py'
                support.write_text("raise RuntimeError('obsolete normal-map requirement')")
                code = '''import assetkit as kit
group=kit.root("PaletteRock")
mat=kit.color_material("Palette",(.3,.4,.2,1))
body=kit.rounded_box("Body",(1,1,1),(0,0,.5),material=mat,owner=group)
plain=kit.color_material("PlainPole",(.05,.05,.05,1))
kit.rounded_box("Pole",(.1,.1,2),(1,0,1),material=plain,owner=group)
image=bpy.data.images.new("Palette",width=4,height=4)
image.generated_color=(.3,.4,.2,1)
image.pack()
texture=mat.node_tree.nodes.new("ShaderNodeTexImage")
texture.image=image
shader=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
mat.node_tree.links.new(texture.outputs['Color'],shader.inputs['Base Color'])
finish_asset(material_mode="textured")
'''
                result = await server.execute_blender_code(cap, code)
                self.assertTrue(result['ok'], result['log'])
                payload = (server.DATA / 'model/asset.glb').read_bytes()
                document = json.loads(payload[20:20 + int.from_bytes(payload[12:16], 'little')])
                self.assertTrue(document['images'])
                materials = {material['name']: material for material in document['materials']}
                self.assertTrue(materials['Palette']['pbrMetallicRoughness']['baseColorTexture'])
                self.assertNotIn('baseColorTexture', materials['PlainPole']['pbrMetallicRoughness'])
                self.assertTrue(all('normalTexture' not in material for material in materials.values()))
                self.assertTrue((server.DATA / 'model/source.blend').is_file())
            finally:
                server.DATA = previous

    async def test_authored_origin_survives_export_and_preview(self):
        previous = server.DATA
        with tempfile.TemporaryDirectory() as directory:
            server.DATA = pathlib.Path(directory)
            cap = '12345678-1234-1234-1234-123456789abc'
            (server.DATA / 'capabilities').mkdir()
            (server.DATA / 'capabilities' / f'{cap}.json').write_text(json.dumps({'directory': 'model', 'role': 'builder'}))
            try:
                code = '''import assetkit as kit
group=kit.root("Projectile")
mat=kit.color_material("Snow",(.9,.95,1,1))
kit.rounded_box("Snowball",(.4,.4,.4),(0,0,0),material=mat,owner=group)
finish_asset(material_mode="poly",origin="authored")
'''
                result = await server.execute_blender_code(cap, code)
                self.assertTrue(result['ok'], result['log'])
                self.assertEqual(result['metrics']['origin'], 'authored')
                for node in result['metrics']['readiness']['nodes']:
                    self.assertEqual(node['pivot'], [0, 0, 0])
                payload = (server.DATA / 'model/asset.glb').read_bytes()
                document = json.loads(payload[20:20 + int.from_bytes(payload[12:16], 'little')])
                for node in document['nodes']:
                    self.assertEqual(node.get('translation', [0, 0, 0]), [0, 0, 0])
                preview = await server.asset_workspace({'capability': cap, 'operation': 'run', 'mode': 'quick'})
                self.assertTrue(preview['ok'], preview['log'])
                self.assertEqual(payload, (server.DATA / 'model/asset.glb').read_bytes())
                self.assertTrue((server.DATA / 'model/preview/front.png').is_file())
            finally:
                server.DATA = previous

    async def test_draft_final_failure_and_rebuild(self):
        previous=server.DATA
        with tempfile.TemporaryDirectory() as directory:
            server.DATA=pathlib.Path(directory)
            cap='12345678-1234-1234-1234-123456789abc'
            (server.DATA/'capabilities').mkdir()
            baseline=server.DATA/'baseline/shape.json'
            baseline.parent.mkdir()
            baseline.write_text(json.dumps({'width':1}))
            code=f"import json, random\nimport numpy as np\nwidth=json.load(open({baseline.as_posix()!r}))['width'] * (1 + random.random() * .1 + np.random.random() * .1)\n"+CODE.replace('"Body",(1,1,1)', '"Body",(width,1,1)')
            (server.DATA/'capabilities'/f'{cap}.json').write_text(json.dumps({'directory':'model','role':'builder','seed':17,'inputs':['baseline/shape.json']}))
            try:
                first_failure=await server.execute_blender_code(cap,'raise RuntimeError("first build failure")')
                self.assertFalse(first_failure['ok'])
                self.assertFalse(first_failure['lastGoodRetained'])
                await server.asset_workspace({'capability':cap,'operation':'write','code':code})
                draft=await server.asset_workspace({'capability':cap,'operation':'run','mode':'quick'})
                self.assertTrue(draft['ok'],draft['log'])
                dest=server.DATA/'model'
                self.assertTrue((dest/'preview/front.png').exists())
                self.assertTrue((dest/'preview/sprites.png').exists())
                self.assertFalse((dest/'sprites.png').exists())
                self.assertFalse((dest/'asset.glb').exists())
                final=await server.asset_workspace({'capability':cap,'operation':'run','mode':'final'})
                self.assertTrue(final['ok'],final['log'])
                self.assertTrue(any(f['code']=='socket_parent' and f['object']=='socket_orphan' for f in final['metrics']['readiness']['findings']))
                self.assertEqual(final['scriptSha256'],hashlib.sha256((dest/'asset.py').read_bytes()).hexdigest())
                self.assertEqual(json.loads((dest/'params.json').read_text()),{'seed':17})
                original=(dest/'asset.glb').read_bytes()
                doc=json.loads(original[20:20+int.from_bytes(original[12:16],'little')])
                nodes={n['name']:n for n in doc['nodes']}
                self.assertIn('socket_grip',nodes)
                self.assertTrue(nodes['Hinge'].get('children'))
                self.assertTrue(doc.get('animations'))
                self.assertEqual(final['metrics']['readiness']['clips']['Open']['end'],2)
                layout=json.loads((dest/'sprites.json').read_text())
                self.assertEqual(len(layout['cells']),4)
                with Image.open(dest/'sprites.png') as sheet:
                    self.assertEqual(sheet.size,(64,64))
                    self.assertIn('A',sheet.getbands())
                    self.assertEqual(sheet.getchannel('A').getextrema(),(0,255))
                # Freeze the successful version before a later failed edit.
                package=server.DATA/'source.zip'
                with zipfile.ZipFile(package,'w') as bundle:
                    for path in dest.rglob('*'):
                        if path.is_file() and not any(p in ['build-support','preview','script-revisions','__pycache__'] for p in path.relative_to(dest).parts):
                            bundle.write(path,path.relative_to(dest).as_posix())
                failure=await server.execute_blender_code(cap,'raise RuntimeError("intentional failure")')
                self.assertFalse(failure['ok'])
                self.assertTrue(failure['lastGoodRetained'])
                self.assertEqual(original,(dest/'asset.glb').read_bytes())
                self.assertFalse(json.loads((dest/'build-state.json').read_text())['ok'])
                baseline.write_text(json.dumps({'width':99}))
                other=server.DATA/'relocated'
                with zipfile.ZipFile(package) as bundle:bundle.extractall(other)
                proc=await asyncio.create_subprocess_exec(sys.executable,str(other/'render.py'),'--mode','final','--blender',os.environ['BLENDER_BIN'],stdout=asyncio.subprocess.PIPE,stderr=asyncio.subprocess.STDOUT)
                output,_=await proc.communicate()
                self.assertEqual(proc.returncode,0,output.decode()[-2000:])
                rebuilt=json.loads((other/'metrics.json').read_text())
                self.assertEqual(rebuilt['dimensions'],final['metrics']['dimensions'])
                self.assertEqual(rebuilt['triangles'],final['metrics']['triangles'])
                self.assertTrue((other/'output-current.json').exists())
                offline_good=(other/'asset.glb').read_bytes()
                (other/'asset.py').write_text('raise RuntimeError("offline failure")')
                proc=await asyncio.create_subprocess_exec(sys.executable,str(other/'render.py'),'--mode','final','--blender',os.environ['BLENDER_BIN'],stdout=asyncio.subprocess.PIPE,stderr=asyncio.subprocess.STDOUT)
                await proc.communicate()
                self.assertNotEqual(proc.returncode,0)
                self.assertEqual((other/'asset.glb').read_bytes(),offline_good)
                (other/'asset.py').write_text('from pathlib import Path\nPath(OUTPUT_DIR, "asset.glb").write_bytes(b"corrupt")\nraise RuntimeError("legacy offline failure")')
                proc=await asyncio.create_subprocess_exec(os.environ['BLENDER_BIN'],'-b','--factory-startup','--python-exit-code','1','--python',str(other/'rebuild.py'),stdout=asyncio.subprocess.PIPE,stderr=asyncio.subprocess.STDOUT)
                await proc.communicate()
                self.assertNotEqual(proc.returncode,0)
                self.assertEqual((other/'asset.glb').read_bytes(),offline_good)
            finally:server.DATA=previous

if __name__=='__main__':unittest.main()
