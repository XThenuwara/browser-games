import * as THREE from 'three'

/** The stage without WebGL. `pointer` is where the mouse touches the ground. */
export const stubStage = (pointer: { x: number; y: number }) =>
  class Stage {
    scene = new THREE.Scene()
    camera = new THREE.PerspectiveCamera()
    focus = new THREE.Vector3()
    distance = 30
    time = 0
    shakeOn = true
    setMood() {}
    setShadows() {}
    shadowEvery = 1
    keepPace() {}
    freshPlace() {}
    setGlow() {}
    setMist() {}
    setLift() {}
    heroLight() {}
    shake() {}
    spark() {}
    text() {}
    clearEffects() {}
    dispose() {}
    pick() {
      return null
    }
    project() {
      return { x: 10, y: 10 }
    }
    groundAt() {
      return { ...pointer }
    }
    frame(dt: number) {
      this.time += dt
      this.scene.updateMatrixWorld()
    }
  }
