// Draws the two sample products with code, so nobody else's rights are involved. Run: npm run models
import { writeFile } from 'node:fs/promises'
import { BoxGeometry, CylinderGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, TorusGeometry, Vector2 } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'

// The exporter was written for browsers. This is the one browser part that Node.js does not have.
globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(result => { this.result = result; this.onloadend() }) }
}

const paint = (color, roughness, metalness = 0) => new MeshStandardMaterial({ color, roughness, metalness })
const add = (group, geometry, material, ...at) => { const mesh = new Mesh(geometry, material); mesh.position.set(...at); group.add(mesh); return mesh }

const mug = new Group()
const profile = [[0, 0], [.36, 0], [.4, .04], [.4, .9], [.385, .92], [.37, .9], [.37, .08], [0, .06]].map(([x, y]) => new Vector2(x, y))
add(mug, new LatheGeometry(profile, 64), paint(0x1d6f8a, .25), 0, 0, 0)
add(mug, new TorusGeometry(.23, .045, 16, 48, Math.PI), paint(0x1d6f8a, .25), .39, .48, 0).rotation.z = -Math.PI / 2
add(mug, new CylinderGeometry(.37, .37, .01, 64), paint(0x3b1f12, .15), 0, .78, 0)

const stool = new Group(), wood = paint(0xb7793f, .6), steel = paint(0x33363b, .35, .8)
add(stool, new CylinderGeometry(.24, .24, .05, 48), wood, 0, .7, 0)
for (let i = 0; i < 4; i++) {
  const angle = (i * Math.PI) / 2 + Math.PI / 4
  const leg = add(stool, new CylinderGeometry(.014, .014, .7, 12), steel, Math.cos(angle) * .2, .35, Math.sin(angle) * .2)
  leg.rotation.set(-Math.sin(angle) * .12, 0, Math.cos(angle) * .12)
}
add(stool, new TorusGeometry(.215, .01, 12, 48), steel, 0, .25, 0).rotation.x = Math.PI / 2
add(stool, new BoxGeometry(.3, .012, .03), steel, 0, .67, 0)

for (const [name, model] of Object.entries({ mug, stool }))
  await writeFile(new URL(`./${name}.glb`, import.meta.url), Buffer.from(await new GLTFExporter().parseAsync(model, { binary: true })))
