// Procedural mail plane: orange-red high-wing bush plane with skis, built from
// boxes, cylinders and cones. Faces -z when rotation.y is 0.
import * as THREE from 'three';

function mat(color, emissive, intensity) {
  return new THREE.MeshLambertMaterial({ color, emissive: emissive ?? 0x000000, emissiveIntensity: intensity ?? 1 });
}

export function createPlane() {
  const group = new THREE.Group();
  const orange = mat(0xff6b35);
  const cream = mat(0xf2e8d8);
  const dark = mat(0x1c2733);
  const glass = new THREE.MeshLambertMaterial({ color: 0x0e2a3a, emissive: 0x1a4a5a, emissiveIntensity: 0.6 });

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.1, 9, 12), orange);
  fuselage.rotation.x = Math.PI / 2;
  group.add(fuselage);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.4, 12), cream);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -5.6;
  group.add(nose);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 3.4), glass);
  cabin.position.set(0, 0.9, -1.2);
  group.add(cabin);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.5, 8.6), cream);
  stripe.position.set(0, -0.2, 0.2);
  group.add(stripe);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(16, 0.35, 2.6), orange);
  wing.position.set(0, 1.5, -0.6);
  group.add(wing);
  const wingTipL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 2.6), cream);
  wingTipL.position.set(-8, 1.5, -0.6);
  group.add(wingTipL);
  const wingTipR = wingTipL.clone();
  wingTipR.position.x = 8;
  group.add(wingTipR);
  const tailH = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.3, 1.6), orange);
  tailH.position.set(0, 0.7, 4.4);
  group.add(tailH);
  const tailV = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.2, 2.2), orange);
  tailV.position.set(0, 1.8, 4.4);
  group.add(tailV);
  const tailStripe = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.0, 2.2), cream);
  tailStripe.position.set(0, 2.6, 4.4);
  group.add(tailStripe);
  // propeller
  const prop = new THREE.Group();
  const bladeMat = mat(0x222222);
  for (const a of [0, Math.PI / 2]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.4, 0.18), bladeMat);
    blade.rotation.z = a;
    prop.add(blade);
  }
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.2, 10), cream);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.z = -0.4;
  prop.add(spinner);
  prop.position.z = -6.9;
  group.add(prop);
  // skis for the ice
  for (const side of [-1, 1]) {
    const ski = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.25, 3.4), dark);
    ski.position.set(side * 1.6, -1.9, -0.5);
    group.add(ski);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.4, 0.25), dark);
    strut.position.set(side * 1.6, -1.2, -0.5);
    group.add(strut);
  }
  // navigation lights: red left, green right, white tail
  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2222 }));
  navL.position.set(-8.1, 1.5, -0.6);
  group.add(navL);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial({ color: 0x22ff66 }));
  navR.position.set(8.1, 1.5, -0.6);
  group.add(navR);
  const navT = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  navT.position.set(0, 0.9, 5.2);
  group.add(navT);
  // cargo crates slung under the wings (visible while cargo remains)
  const crates = [];
  for (let i = 0; i < 3; i++) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 1.4), mat(0x8a6b3a));
    crate.position.set(-3.4 + i * 3.4, -0.6, 0.6);
    group.add(crate);
    crates.push(crate);
  }
  // a dropped-crate marker is handled by particles; the plane also carries a rescue light
  const rescueLight = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0x5df2a6 }));
  rescueLight.position.set(0, 2.4, 2.5);
  rescueLight.visible = false;
  group.add(rescueLight);

  return {
    group,
    prop,
    setState(sim) {
      const h = sim.heading;
      const pitchAngle = Math.asin(Math.max(-0.9, Math.min(0.9, sim.vy / Math.max(20, sim.speed))));
      const bankAngle = sim.bank * 0.8;
      // skis sit on the ice: the model origin is the fuselage centre, ~2 m up
      group.position.set(sim.x, sim.y + 2.0, sim.z);
      group.rotation.order = 'YXZ';
      group.rotation.y = -h;
      group.rotation.x = pitchAngle;
      group.rotation.z = -bankAngle;
      prop.rotation.z += sim.speed * 0.06;
      for (let i = 0; i < crates.length; i++) crates[i].visible = i < sim.cargo;
      rescueLight.visible = sim.rescued;
    },
  };
}
