import * as THREE from 'three'

/**
 * Просвічування шкіри й волосся в контровому світлі.
 *
 * Живий перегляд: до стандартного матеріалу додається дешевий доданок
 * «світло пройшло крізь тонке місце»: сильний, коли прилад позаду поверхні
 * й світить у камеру, і зосереджений на краях силуету (вуха, крила носа,
 * пасма волосся, пушок на щоках). Тінь у цей доданок не входить — інакше
 * тіло само себе затінює й нічого не просвічується.
 *
 * Шкіра пропускає червоне (кров під шкірою), тканина — свій колір,
 * волосся — теплий ореол свого кольору.
 *
 * Точний кадр: той самий матеріал отримує невелике пропускання з
 * поглинанням усередині (attenuationColor / Distance): тонкі місця
 * (вуха, пальці) світяться червоним, товсті (голова) — гасять світло.
 */

export type TransKind = 'skin' | 'hair'

export interface TransInfo {
  kind: TransKind
  strength: number
}

const HEAD = /* glsl */ `
uniform float uTransStrength;
uniform float uTransHair;
vec3 dvTransTint( vec3 dc ) {
  vec3 c = max( dc, vec3( 1e-4 ) );
  if ( uTransHair > 0.5 ) return pow( c, vec3( 0.6 ) ) * vec3( 1.25, 1.05, 0.85 );
  // шкіра чи тканина в одній текстурі: тон шкіри — r > g > b, не надто темний
  float skin = smoothstep( 0.02, 0.08, c.r - c.g ) * smoothstep( -0.02, 0.03, c.g - c.b ) * smoothstep( 0.08, 0.22, c.r );
  vec3 flesh = pow( c, vec3( 0.5 ) ) * vec3( 1.0, 0.36, 0.22 ) * 1.6;
  vec3 fabric = c * 0.3;
  return mix( fabric, flesh, skin );
}
vec3 dvTrans( vec3 L, vec3 E, vec3 N, vec3 V, vec3 dc ) {
  vec3 Lt = normalize( L + N * 0.3 );
  float back = pow( clamp( dot( V, - Lt ), 0.0, 1.0 ), 4.0 );
  float nv = clamp( abs( dot( N, V ) ), 0.0, 1.0 );
  // тонкі місця лежать на краях силуету; середина обличчя чи тулуба — товста й не просвічує
  float edge = pow( 1.0 - nv, 3.0 );
  float behind = clamp( - dot( N, L ) * 0.7 + 0.3, 0.0, 1.0 );
  float k = uTransHair > 0.5 ? ( 0.15 + 0.85 * pow( 1.0 - nv, 2.0 ) ) : edge;
  return E * dvTransTint( dc ) * ( uTransStrength * back * behind * k * RECIPROCAL_PI * 0.9 );
}
`

function patchLights(src: string): string {
  let s = '\tvec3 dvTransAcc = vec3( 0.0 );\n' + src
  s = s.replace(
    /(getPointLightInfo\( pointLight, geometryPosition, directLight \);)/,
    '$1\n\t\tdvTransAcc += dvTrans( directLight.direction, directLight.color, geometryNormal, geometryViewDir, material.diffuseColor );',
  )
  s = s.replace(
    /(getSpotLightInfo\( spotLight, geometryPosition, directLight \);)/,
    '$1\n\t\tdvTransAcc += dvTrans( directLight.direction, directLight.color, geometryNormal, geometryViewDir, material.diffuseColor );',
  )
  s = s.replace(
    /(getDirectionalLightInfo\( directionalLight, directLight \);)/,
    '$1\n\t\tdvTransAcc += dvTrans( directLight.direction, directLight.color, geometryNormal, geometryViewDir, material.diffuseColor );',
  )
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
			dvTransAcc += dvTrans( dvL, rectAreaLight.color * ( dvArea * dvCos / dvDist2 ), geometryNormal, geometryViewDir, material.diffuseColor );
		}`,
  )
  return s
}

/** Копія матеріалу моделі з просвічуванням. Оригінал не змінюється. */
export function translucentMaterial(src: THREE.Material, info: TransInfo): THREE.Material {
  const m = src.clone() as THREE.MeshStandardMaterial
  m.userData = { ...m.userData, trans: info }
  const uniforms = {
    uTransStrength: { value: info.strength },
    uTransHair: { value: info.kind === 'hair' ? 1 : 0 },
  }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\n' + HEAD)
      .replace('#include <lights_fragment_begin>', patchLights(THREE.ShaderChunk.lights_fragment_begin))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n\treflectedLight.directDiffuse += dvTransAcc;')
  }
  // three.js викликає onBeforeCompile лише для нового шейдера: копія з тим самим ключем
  // отримала б шейдер без наших uniform-ів. Тому ключ залежить від виду й сили.
  const key = 'dv-trans-' + info.kind + '-' + info.strength.toFixed(2)
  m.customProgramCacheKey = () => key
  return m
}

/** Вид матеріалу вбудованої людини за назвою: волосся/вії — у «opacity». */
export function transKindOf(mat: THREE.Material): TransKind {
  return /opacity|hair|lash|brow/i.test(mat.name) ? 'hair' : 'skin'
}

/** Для точного кадру: фізичний матеріал з пропусканням і поглинанням усередині. */
export function pathTracedTranslucent(src: THREE.Material, info: TransInfo): THREE.Material {
  const s = src as THREE.MeshStandardMaterial
  if (info.kind === 'hair') {
    // волосся: тонкі пасма, світло проходить і розсіюється
    const p = new THREE.MeshPhysicalMaterial()
    THREE.MeshStandardMaterial.prototype.copy.call(p, s)
    p.transmission = 0.35 * info.strength
    p.thickness = 0
    p.ior = 1.3
    p.defines = { STANDARD: '', PHYSICAL: '' }
    return p
  }
  const p = new THREE.MeshPhysicalMaterial()
  THREE.MeshStandardMaterial.prototype.copy.call(p, s)
  p.transmission = 0.22 * info.strength
  p.thickness = 0.01
  p.ior = 1.4
  p.attenuationColor = new THREE.Color('#ff5a3a')
  p.attenuationDistance = 0.006
  p.defines = { STANDARD: '', PHYSICAL: '' }
  return p
}
