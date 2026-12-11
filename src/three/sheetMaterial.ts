import * as THREE from 'three'

/**
 * Тонке напівпрозоре полотно (шифон, поліетиленова плівка).
 *
 * Живий перегляд: до звичайного освітлення додається світло, що пройшло крізь
 * полотно з протилежного боку: дифузна частина (пропорційна cos кута падіння)
 * і вузька «пряма» частина, коли дивишся крізь полотно на прилад.
 * Тінь від предметів між приладом і полотном враховується (додаток іде після тіні).
 */
export interface SheetInfo {
  /** частка світла, що проходить крізь полотно */
  transmit: number
  /** вузький прямий пучок крізь полотно (плівка ~0.6, тканина ~0.15) */
  forward: number
}

const HEAD = /* glsl */ `
uniform float uSheetT;
uniform float uSheetF;
vec3 dvSheet( vec3 L, vec3 E, vec3 N, vec3 V, vec3 dc ) {
  float nl = dot( N, L );
  if ( nl >= 0.0 ) return vec3( 0.0 );
  float diff = -nl * RECIPROCAL_PI;
  float fwd = pow( clamp( dot( -V, L ), 0.0, 1.0 ), 10.0 ) * 1.6;
  return E * ( dc * uSheetT * diff + mix( dc, vec3( 1.0 ), 0.6 ) * uSheetF * fwd );
}
`
const CALL = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );'

function patchLights(src: string): string {
  let s = '\tvec3 dvSheetAcc = vec3( 0.0 );\n' + src
  s = s.split(CALL).join('dvSheetAcc += dvSheet( directLight.direction, directLight.color, geometryNormal, geometryViewDir, material.diffuseColor );\n\t\t' + CALL)
  s = s.replace(
    /(rectAreaLight = rectAreaLights\[ i \];)/,
    `$1
		{
			vec3 dvD = rectAreaLight.position - geometryPosition;
			float dvDist2 = max( dot( dvD, dvD ), 1e-4 );
			vec3 dvL = dvD * inversesqrt( dvDist2 );
			vec3 dvNl = cross( rectAreaLight.halfWidth, rectAreaLight.halfHeight );
			float dvArea = 4.0 * length( dvNl );
			float dvCos = max( dot( normalize( dvNl ), dvL ), 0.0 );
			dvSheetAcc += dvSheet( dvL, rectAreaLight.color * ( dvArea * dvCos / dvDist2 ), geometryNormal, geometryViewDir, material.diffuseColor );
		}`,
  )
  return s
}

export function makeSheet(m: THREE.MeshStandardMaterial, info: SheetInfo) {
  m.userData = { ...m.userData, sheet: info }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSheetT = { value: info.transmit }
    sh.uniforms.uSheetF = { value: info.forward }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\n' + HEAD)
      .replace('#include <lights_fragment_begin>', patchLights(THREE.ShaderChunk.lights_fragment_begin))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n\treflectedLight.directDiffuse += dvSheetAcc;')
  }
  const key = 'dv-sheet-' + info.transmit.toFixed(2) + '-' + info.forward.toFixed(2)
  m.customProgramCacheKey = () => key
  return m
}

/** Для точного кадру: фізичне тонке полотно з пропусканням. */
export function pathTracedSheet(src: THREE.MeshStandardMaterial, info: SheetInfo): THREE.Material {
  const p = new THREE.MeshPhysicalMaterial({
    color: src.color.clone(),
    vertexColors: src.vertexColors,
    roughness: Math.max(0.15, src.roughness),
    transmission: Math.min(0.95, info.transmit + info.forward * 0.3),
    thickness: 0,
    ior: 1.2,
    side: THREE.DoubleSide,
    normalMap: src.normalMap,
    normalScale: src.normalScale.clone(),
  })
  return p
}
