"""Exercise the export gate with real embedded PNG bytes and material bindings."""
import io
import json
import struct
import unittest
from PIL import Image
from blender.build_artifacts import validate_normal_textures


def glb(images, materials, sources=None):
    binary = bytearray()
    views = []
    for image in images:
        output = io.BytesIO()
        image.save(output, format='PNG')
        data = output.getvalue()
        views.append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(data)})
        binary.extend(data)
        binary.extend(b'\0' * (-len(binary) % 4))
    document = json.dumps({
        'asset': {'version': '2.0'},
        'buffers': [{'byteLength': len(binary)}],
        'bufferViews': views,
        'images': [{'name': f'map-{i}', 'bufferView': i, 'mimeType': 'image/png'} for i in range(len(images))],
        'textures': [{'source': i} for i in (sources if sources is not None else range(len(images)))],
        'materials': materials,
    }).encode()
    document += b' ' * (-len(document) % 4)
    return (struct.pack('<4sII', b'glTF', 2, 28 + len(document) + len(binary))
            + struct.pack('<I4s', len(document), b'JSON') + document
            + struct.pack('<I4s', len(binary), b'BIN\0') + binary)


def extrema(data):
    with Image.open(io.BytesIO(data)) as image:
        ranges = image.convert('RGB').getextrema()
        return min(low for low, _ in ranges) / 255, max(high for _, high in ranges) / 255


class TextureValidationTests(unittest.TestCase):
    def test_blank_normals_fail_with_repair_instructions(self):
        for color in [(0, 0, 0, 255), (255, 255, 255, 255)]:
            with self.subTest(color=color):
                payload = glb([Image.new('RGBA', (4, 4), color)], [
                    {'name': 'Timber', 'normalTexture': {'index': 0}},
                ])
                with self.assertRaisesRegex(ValueError, "map-0.*Timber.*before writing pixels"):
                    validate_normal_textures(payload, extrema)

    def test_texture_index_resolves_image_source(self):
        payload = glb([Image.new('RGB', (4, 4), (0, 0, 0)),
                       Image.new('RGB', (4, 4), (128, 128, 255))], [
            {'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}},
             'normalTexture': {'index': 1}},
        ], sources=[1, 0])
        with self.assertRaisesRegex(ValueError, 'map-0'):
            validate_normal_textures(payload, extrema)

    def test_valid_quiet_surfaces_and_atlas_padding_pass(self):
        flat = Image.new('RGBA', (4, 4), (128, 128, 255, 0))
        flat.putpixel((0, 0), (0, 0, 0, 0))
        payload = glb([Image.new('RGB', (4, 4), (0, 0, 0)), flat], [
            {'name': 'Black paint', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}}},
            {'name': 'Flat color'},
            {'name': 'Smooth', 'normalTexture': {'index': 1}},
            {'name': 'Disabled normal', 'normalTexture': {'index': 0, 'scale': 0}},
        ])
        validate_normal_textures(payload, extrema)

    def test_no_images_is_valid(self):
        validate_normal_textures(glb([], [{}]), extrema)


if __name__ == '__main__':
    unittest.main()
