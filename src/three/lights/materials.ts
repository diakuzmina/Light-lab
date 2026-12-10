import * as THREE from 'three'

export const M = {
  metal: new THREE.MeshStandardMaterial({ color: '#1b1c1f', roughness: 0.38, metalness: 0.85 }),
  chrome: new THREE.MeshStandardMaterial({ color: '#b9bcc2', roughness: 0.18, metalness: 1 }),
  alu: new THREE.MeshStandardMaterial({ color: '#3a3c42', roughness: 0.32, metalness: 0.85 }),
  plastic: new THREE.MeshStandardMaterial({ color: '#25262a', roughness: 0.55 }),
  plasticLight: new THREE.MeshStandardMaterial({ color: '#d7d5d0', roughness: 0.5 }),
  rubber: new THREE.MeshStandardMaterial({ color: '#0b0b0c', roughness: 0.95 }),
  fabric: new THREE.MeshStandardMaterial({ color: '#0d0d0e', roughness: 0.92, side: THREE.DoubleSide }),
  silverIn: new THREE.MeshStandardMaterial({ color: '#cfd0d2', roughness: 0.3, metalness: 0.95, side: THREE.DoubleSide }),
  whiteIn: new THREE.MeshStandardMaterial({ color: '#efeeea', roughness: 0.85, side: THREE.DoubleSide }),
  goldIn: new THREE.MeshStandardMaterial({ color: '#d8a64a', roughness: 0.3, metalness: 0.95, side: THREE.DoubleSide }),
  sand: new THREE.MeshStandardMaterial({ color: '#3b3127', roughness: 1 }),
  red: new THREE.MeshStandardMaterial({ color: '#7a1410', roughness: 0.6 }),
  screen: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb36b').multiplyScalar(25) }),
  screenBlue: new THREE.MeshBasicMaterial({ color: new THREE.Color('#6fd0ff').multiplyScalar(25) }),
}
