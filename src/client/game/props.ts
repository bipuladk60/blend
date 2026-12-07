import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/** `matrix` is the primitive's node transform (carries KHR_mesh_quantization dequantization). */
export type Piece = { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4 }[];
export type Props = { tile: Piece; stone: Piece; socket: Piece; cap: Piece; frame_edge: Piece; frame_corner: Piece };

const NAMES = ['tile', 'stone', 'socket', 'cap', 'frame_edge', 'frame_corner'] as const;

/** Load the Blender props once. Each piece is a list of (geometry, material) primitives at the cell origin. */
export async function loadProps(): Promise<Props> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync('/models/props.glb');
  gltf.scene.updateMatrixWorld(true);
  const pieces = new Map<string, Piece>();
  for (const name of NAMES) {
    const node = gltf.scene.getObjectByName(name);
    if (!node) throw new Error(`props.glb is missing ${name}`);
    const prims: Piece = [];
    node.traverse((o) => {
      if (o instanceof THREE.Mesh && o.geometry instanceof THREE.BufferGeometry && o.material instanceof THREE.Material) {
        prims.push({ geometry: o.geometry, material: o.material, matrix: o.matrixWorld.clone() });
      }
    });
    pieces.set(name, prims);
  }
  const get = (n: (typeof NAMES)[number]): Piece => {
    const p = pieces.get(n);
    if (!p || p.length === 0) throw new Error(`empty piece ${n}`);
    return p;
  };
  return { tile: get('tile'), stone: get('stone'), socket: get('socket'), cap: get('cap'), frame_edge: get('frame_edge'), frame_corner: get('frame_corner') };
}
