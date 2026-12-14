const designs = [
  {
    name: "약속의 손길",
    paper: "#fbf7ee",
    ink: "#344f40",
    path: "M34 33 108 95 135 111 151 107 182 125 Q190 133 181 139 L168 137 182 147 Q187 157 177 160 L159 153 168 164 Q169 173 160 172 L145 162 149 172 Q146 180 137 173 L109 149 78 127 31 82 M267 26 204 89 187 103 159 111 M276 72 231 123 208 150 181 162 M108 95 91 118 M204 89 224 107 M128 134 159 153 M144 123 168 137 M137 148 145 162",
  },
  {
    name: "정원의 인사",
    paper: "#edf1e7",
    ink: "#45634b",
    path: "M106 170 Q129 123 148 89 Q156 56 150 33 M148 89 Q168 70 194 55 M148 89 Q128 77 110 50 M135 114 Q110 111 87 94 M141 102 Q167 108 193 91 M124 139 Q148 126 175 131 M150 33 C120 16 127 52 150 58 C176 47 177 17 150 33 M194 55 C179 23 217 33 204 62 C224 76 196 82 194 55 M110 50 Q79 22 81 57 Q92 72 110 50 M87 94 Q66 64 57 90 Q56 113 87 94 M193 91 Q200 60 224 78 Q230 101 193 91 M175 131 Q193 109 211 126 Q217 147 175 131",
  },
  {
    name: "두 개의 반지",
    paper: "#f5ebdf",
    ink: "#735946",
    path: "M64 122 A51 41 -22 1 1 165 96 A51 41 -22 1 1 64 122 Z M76 120 A39 29 -22 1 0 153 99 A39 29 -22 1 0 76 120 Z M140 105 A50 37 22 1 1 238 125 A50 37 22 1 1 140 105 Z M153 108 A37 24 22 1 0 225 122 A37 24 22 1 0 153 108 Z M165 75 174 50 197 44 209 65 193 82 M174 50 187 76 197 44 M70 61 70 42 M60 51 80 51 M233 52 233 35 M224 44 242 44",
  },
  {
    name: "둘만의 산책",
    paper: "#eaf0f2",
    ink: "#344c5b",
    path: "M29 124 Q63 93 104 113 T164 119 Q191 93 269 120 M26 145 Q89 131 124 146 T273 146 M54 132 54 63 M38 106 Q54 88 69 108 M40 89 Q54 72 66 88 M227 128 227 54 M206 110 Q225 86 247 111 M211 91 Q226 70 242 91 M109 64 A12 12 0 1 0 133 64 A12 12 0 1 0 109 64 M157 67 A12 12 0 1 0 181 67 A12 12 0 1 0 157 67 M121 77 Q108 79 104 106 L91 132 137 132 128 108 128 86 148 101 162 92 M167 79 Q176 79 180 91 L186 125 156 125 159 103 M116 132 114 152 M126 132 129 151 M162 125 159 149 M178 125 183 149",
  },
];

function paper(canvas, style) {
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = style.paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = style.ink;
  ctx.strokeStyle = style.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  return ctx;
}

function drawPostcardBorder(ctx, canvas) {
  ctx.lineWidth = 2;
  ctx.strokeRect(55, 55, canvas.width - 110, canvas.height - 110);
}

function lettering(ctx, text, y, size, maxWidth, serif = true, fontFamily = null) {
  ctx.font = `${size}px ${fontFamily || (serif ? '"Noto Serif KR", Georgia, serif' : '"Noto Sans KR", sans-serif')}`;
  ctx.fillText(text, ctx.canvas.width / 2, y, maxWidth);
}

function lines(ctx, text, maxWidth) {
  const result = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const character of paragraph) {
      if (line && ctx.measureText(line + character).width > maxWidth) {
        result.push(line.trim());
        line = "";
      }
      line += character;
    }
    result.push(line.trim());
  }
  return result;
}

export const calligraphyThemes = [
  {
    name: "다정한 날",
    phrase: ["같은 곳을 바라보며 함께 걸어가요"],
    inputPhrase: ["같은 곳을 바라보며 함께 걸어가요", "서로의 곁에 오래 머물러요"],
    phraseSize: 100,
    ink: "#865755",
    font: '"Nanum Brush Script", cursive',
  },
  {
    name: "같은 계절",
    phrase: ["서로의 사계절을 사랑으로 채우길"],
    inputPhrase: ["서로의 사계절을 사랑으로 채우길", "우리의 시간을 기억해 주세요"],
    phraseSize: 100,
    ink: "#344c62",
    font: '"Nanum Pen Script", cursive',
  },
  {
    name: "봄의 약속",
    phrase: ["봄처럼 설레고 꽃처럼 피어나는 계절"],
    inputPhrase: ["봄처럼 설레고 꽃처럼 피어나는 계절", "사랑으로 함께 시작합니다"],
    phraseSize: 120,
    ink: "#365446",
    font: '"East Sea Dokdo", cursive',
  },
  {
    name: "오래도록",
    phrase: ["함께하는 모든", "순간이 행복하길"],
    inputPhrase: ["함께하는 모든\n순간이 행복하길", "오래도록 행복하게 살겠습니다"],
    phraseSize: 80,
    ink: "#78502e",
    font: '"Gowun Batang", "Noto Serif KR", serif',
    border: true,
  },
];

function drawCover(ctx, image, x, y, width, height) {
  const scale = Math.max(width / image.width, height / image.height);
  const sourceWidth = width / scale;
  const sourceHeight = height / scale;
  ctx.drawImage(
    image,
    (image.width - sourceWidth) / 2,
    (image.height - sourceHeight) / 2,
    sourceWidth,
    sourceHeight,
    x,
    y,
    width,
    height,
  );
}

export function renderCalligraphy(canvas, theme, names, phrase = null) {
  const ctx = paper(canvas, { paper: "#fff", ink: theme.ink });
  const { width, height } = canvas;
  const scale = width / 1800;
  const lineStep = 138 * scale;
  const center = height * 0.45;
  if (theme.border) drawPostcardBorder(ctx, canvas);
  ctx.font = `${(theme.phraseSize || 108) * scale}px ${theme.font}`;
  const linesToRender = phrase ? phrase.split(/\r?\n/) : theme.phrase;
  linesToRender.forEach((line, index) => {
    ctx.fillText(line, width / 2, center + (index - (linesToRender.length - 1) / 2) * lineStep, width - 240 * scale);
  });
  lettering(ctx, names, height * 0.77, 48 * scale, width - 240 * scale);
}

export function renderGallery(canvas, photos, count, style) {
  const ctx = paper(canvas, style);
  const padding = 48;
  const gap = 32;
  const horizontal = canvas.width > canvas.height;
  const availableWidth = canvas.width - padding * 2;
  const availableHeight = canvas.height - padding * 2;
  const width = horizontal ? (availableWidth - gap * (count - 1)) / count : availableWidth;
  const height = horizontal ? availableHeight : (availableHeight - gap * (count - 1)) / count;
  for (let i = 0; i < count; i++) {
    const left = horizontal ? padding + i * (width + gap) : padding;
    const top = horizontal ? padding : padding + i * (height + gap);
    if (photos[i]) {
      drawCover(ctx, photos[i].image, left, top, width, height);
      continue;
    }
    ctx.fillStyle = "#f3f2ee";
    ctx.fillRect(left, top, width, height);
    ctx.fillStyle = style.ink;
    ctx.font = '46px "Noto Serif KR", serif';
    ctx.fillText(`사진 ${i + 1}`, left + width / 2, top + height / 2, width);
  }
}

export function renderFront(canvas, style, art, names = "한아름 · 정다운", textSizes = {}) {
  const ctx = paper(canvas, style);
  const scale = canvas.width / 1800;
  if (art) {
    if (textSizes.containArt) {
      const scale = Math.min(canvas.width / art.width, canvas.height / art.height);
      const width = art.width * scale;
      const height = art.height * scale;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(art, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    } else {
      drawCover(ctx, art, 0, 0, canvas.width, canvas.height);
    }
  } else {
    ctx.save();
    ctx.translate(245 * scale, canvas.height / 2 - 555 * scale);
    ctx.scale(4.35 * scale, 4.35 * scale);
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke(new Path2D(style.path));
    ctx.restore();
  }
  const eyebrowSize = textSizes.eyebrow ?? 30 * scale;
  const namesSize = textSizes.names ?? 62 * scale;
  lettering(ctx, "OUR WEDDING DAY", canvas.height * (985 / 1200), eyebrowSize, 1400 * scale, false);
  lettering(ctx, names, canvas.height * (1075 / 1200), namesSize, 1400 * scale);
}

export function renderBack(canvas, style, { names, date, venue, address, greeting, border = false, nameFont = null }) {
  const ctx = paper(canvas, style);
  const sx = canvas.width / 1800;
  if (border) drawPostcardBorder(ctx, canvas);
  ctx.font = `${42 * sx}px "Noto Sans KR", sans-serif`;
  const rows = [
    { text: "결혼합니다", size: 41, gap: 0 },
    { text: names, size: 82, gap: 53, font: nameFont },
    { text: date, size: 49, gap: 57, serif: false },
    { text: venue, size: 48, gap: 58 },
    ...(address ? [{ text: `(${address})`, size: 34, gap: 18, serif: false }] : []),
    ...lines(ctx, greeting, 1330 * sx)
      .slice(0, 7)
      .map((text, index) => ({
        text,
        size: 42,
        gap: index === 0 ? 64 : 15,
        serif: false,
      })),
  ];
  const height = rows.reduce((total, { size, gap }) => total + size + gap, 0) * sx;
  let top = (canvas.height - height) / 2;
  for (const row of rows) {
    top += row.gap * sx;
    lettering(ctx, row.text, top + (row.size * sx) / 2, row.size * sx, 1450 * sx, row.serif, row.font || null);
    top += row.size * sx;
  }
}

export function makeLineArt(image, style, portrait = false) {
  const canvas = document.createElement("canvas");
  canvas.width = portrait ? 1000 : 1500;
  canvas.height = portrait ? 1500 : 880;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const scale = Math.max(canvas.width / image.width, canvas.height / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.filter = "blur(1.8px) grayscale(1)";
  ctx.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const gray = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < gray.length; i++) gray[i] = pixels.data[i * 4];
  const base = style.paper
    .slice(1)
    .match(/../g)
    .map((channel) => Number.parseInt(channel, 16));
  const ink = style.ink
    .slice(1)
    .match(/../g)
    .map((channel) => Number.parseInt(channel, 16));
  const stride = canvas.width;
  for (let i = 0; i < gray.length; i++) {
    const x = i % stride;
    const edge =
      x > 0 && x < stride - 1 && i >= stride && i < gray.length - stride
        ? Math.hypot(gray[i + 1] - gray[i - 1], gray[i + stride] - gray[i - stride])
        : 0;
    const strength = Math.min(1, Math.max(0, (edge - 6) / 32));
    for (let channel = 0; channel < 3; channel++) {
      pixels.data[i * 4 + channel] = base[channel] + (ink[channel] - base[channel]) * strength;
    }
    pixels.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

export { designs };
