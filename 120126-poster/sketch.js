let particles = [];
let num = 7500;
let m = 4;
let n = 2;
let threshold = 0.1;
let textMix = 0; // 0 = Chladni, 1 = text
let transitionStart = null;

async function setup() {
  createCanvas(1080, 1920);

  await document.fonts.load('bold 16px "Montserrat"');

  ccnyc(0, 0); // Initialize the mask and its destination points.
  ccnyc.points = shuffle(ccnyc.points);
  ccnyc.nextPoint = 0;

  for (let i = 0; i < num; i++) {
    particles.push(new Particle());
  }
}

function draw() {
  background(0);

  if (transitionStart !== null) {
    const progress = constrain((millis() - transitionStart) / 3000, 0, 1);

    textMix = progress * progress * (3 - 2 * progress);
  }

  // Update every particle once.
  for (const p of particles) {
    p.update();
  }

  // Draw the background pattern.
  for (const p of particles) {
    if (!p.isTextParticle) p.display();
  }

  // Cover the pattern beneath and around the letters.
  image(ccnyc.halo, 0, 0);

  // Draw text particles over the cleared area.
  for (const p of particles) {
    if (p.isTextParticle) p.display();
  }
}

function ccnyc(x, y) {
  // Build the text mask once, rebuilding if the canvas size changes.
  if (
    !ccnyc.mask ||
    ccnyc.mask.width !== width ||
    ccnyc.mask.height !== height
  ) {
    if (ccnyc.mask) ccnyc.mask.remove();

    const mask = createGraphics(width, height);
    mask.pixelDensity(1);
    mask.background(0);
    mask.fill(255);
    mask.noStroke();
    mask.textFont("Montserrat");
    mask.textStyle(BOLD);
    mask.textAlign(CENTER, CENTER);

    // Build a black silhouette with a 16px halo.
    if (ccnyc.halo) ccnyc.halo.remove();

    const halo = createGraphics(width, height);
    halo.pixelDensity(1);
    halo.textFont("Montserrat"); // Match your mask's font.
    halo.textStyle(BOLD); // Match your mask's style.
    halo.textAlign(CENTER, CENTER);
    halo.fill(0);
    halo.stroke(0);
    halo.strokeWeight(32); // Half extends outward: 16px.
    halo.strokeJoin(ROUND);

    ccnyc.halo = halo;

    const lines = "CCNYC, DEC 1ST, HEX HOUSE, 6 - 8PM"
      .split(",")
      .map((line) => line.trim());

    const baseSize = width * 0.3;
    const lineSpacing = baseSize * 1;

    lines.forEach((line, i) => {
      mask.textSize(baseSize);

      // Shrink longer lines to fit within the side margins.
      const fit = Math.min(1, (width * 0.88) / mask.textWidth(line));
      mask.textSize(baseSize * fit);

      mask.text(
        line,
        width / 2,
        height / 2 + (i - (lines.length - 1) / 2) * lineSpacing,
      );

      halo.textSize(baseSize * fit);
      halo.text(
        line,
        width / 2,
        height / 2 + (i - (lines.length - 1) / 2) * lineSpacing,
      );
    });

    mask.loadPixels();
    ccnyc.mask = mask;
    ccnyc.points = [];

    // Sample every 5 pixels instead of storing every text pixel.
    const spacing = 5;

    for (let py = 0; py < height; py += spacing) {
      for (let px = 0; px < width; px += spacing) {
        const index = 4 * (py * width + px);

        // Keep points well inside the white text.
        if (mask.pixels[index] > 240) {
          ccnyc.points.push(createVector(px + 0.5, py + 0.5));
        }
      }
    }
  }

  if (x < 0 || x > 1 || y < 0 || y > 1) return 1;

  const px = Math.min(width - 1, Math.floor(x * width));
  const py = Math.min(height - 1, Math.floor(y * height));
  const index = 4 * (py * width + px);

  return 1 - ccnyc.mask.pixels[index] / 255;
}

function chladni(x, y) {
  let L = 1;
  return (
    cos((n * PI * x) / L) * cos((m * PI * y) / L) +
    cos((m * PI * x) / L) * cos((n * PI * y) / L)
  );
}

function mousePressed() {
  transitionStart = millis();
}
