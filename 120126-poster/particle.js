class Particle {
  constructor() {
    this.position = createVector(random(0, width), random(0, height));
    this.velocity = p5.Vector.random2D(); //gives random vector with magnitude of 1
    this.acceleration = createVector();
    this.isTextParticle = random() < 0.7;
    // this.maxSpeed = 10;
    // this.maxForce = 2;
    this.maxSpeed = this.isTextParticle ? random(12, 28) : 10;

    // Give faster particles proportionally stronger braking.
    this.maxForce = this.isTextParticle
      ? (this.maxSpeed * this.maxSpeed) / 100
      : 2;
    // this.target = random(ccnyc.points).copy();
    this.target = this.position.copy();

    if (this.isTextParticle) {
      const index = ccnyc.nextPoint % ccnyc.points.length;

      this.target = ccnyc.points[index].copy();
      ccnyc.nextPoint++;
    }
  }

  edges() {
    if (this.position.x > width) {
      this.position.x = 0;
    } else if (this.position.x < 0) {
      this.position.x = width;
    }

    if (this.position.y > height) {
      this.position.y = 0;
    } else if (this.position.y < 0) {
      this.position.y = height;
    }
  }

  seekChladni() {
    let x = map(this.position.x, 0, width, 0, 1);
    let y = map(this.position.y, 0, height, 0, 1);
    let val = chladni(x, y);

    let target = this.position.copy();

    // Wander only when outside BOTH the Chladni pattern and the text.
    if (abs(val) > threshold) {
      target.x += random(-10, 10);
      target.y += random(-10, 10);
    }

    let desired = p5.Vector.sub(target, this.position);
    desired.setMag(this.maxSpeed);
    let steering = p5.Vector.sub(desired, this.velocity);
    steering.limit(this.maxForce);

    return steering;
  }

  seekText() {
    const desired = p5.Vector.sub(this.target, this.position);
    const distance = desired.mag();

    // Slow down within 100 pixels of the destination.
    const arrivalRadius = 100;
    const speed = this.maxSpeed * Math.min(distance / arrivalRadius, 1);

    desired.setMag(speed);

    let x = map(this.position.x, 0, width, 0, 1);
    let y = map(this.position.y, 0, height, 0, 1);
    let val = ccnyc(x, y);

    if (abs(val) > threshold) {
      const wanderStrength = 0.1;
      const jitter = speed * wanderStrength;

      desired.x += random(-jitter, jitter);
      desired.y += random(-jitter, jitter);
    }

    const steering = p5.Vector.sub(desired, this.velocity);
    steering.limit(this.maxForce);

    return steering;
  }

  // seek() {
  //   const chladniForce = this.seekChladni();
  //   // const textForce = this.seekText();

  //   const steering = p5.Vector.lerp(chladniForce, textForce, textMix);

  //   steering.limit(this.maxForce);
  //   return steering;
  // }

  update() {
    this.edges();

    const force = this.isTextParticle ? this.seekText() : this.seekChladni();

    this.acceleration.add(force);
    this.velocity.add(this.acceleration);
    this.velocity.limit(this.maxSpeed);
    this.position.add(this.velocity);
    this.acceleration.mult(0);
  }

  display() {
    stroke(255);
    square(this.position.x, this.position.y, 4);
  }
}
