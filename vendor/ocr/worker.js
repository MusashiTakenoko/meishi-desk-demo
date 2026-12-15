// One disposable worker per photo. Only the model and WebAssembly are fetched
// from the host. The user's photo stays in this worker's memory.
importScripts('tesseract-core-simd-lstm.js');

async function modelBytes() {
  const response = await fetch('jpn.traineddata.gz');
  if (!response.ok) throw new Error('日本語の認識データを読み込めませんでした');
  const bytes = new Uint8Array(await response.arrayBuffer());
  // Some static hosts already decompress .gz responses.
  if (bytes[0] !== 31 || bytes[1] !== 139) return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function prepareImage(url) {
  if (!url.startsWith('data:image/')) throw new Error('画像を確認してください');
  const photo = await createImageBitmap(await (await fetch(url)).blob());
  // Keep small contact details legible without oversizing the larger kanji.
  const scale = Math.min(3, 1000 / Math.max(photo.width, photo.height));
  const canvas = new OffscreenCanvas(Math.round(photo.width * scale), Math.round(photo.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
  photo.close();
  return new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer());
}

const compact = text => text.normalize('NFKC').replace(/\s+/g, '');
const height = line => line.bbox.y1 - line.bbox.y0;
const nameChars = /^[\p{Script=Han}々ぁ-んァ-ヶー]+$/u;

// Tesseract inserts spaces between Japanese characters. Only retain an actual
// print gap between the family name and given name.
function nameWithGap(line) {
  const words = line.words.filter(word => nameChars.test(compact(word.text)));
  let split = 0, gap = height(line) * 0.25;
  words.forEach(({bbox}, i) => {
    const dx = i && bbox.x0 - words[i - 1].bbox.x1;
    if (dx > gap) { gap = dx; split = i; }
  });
  const chars = words.map(word => compact(word.text));
  return [chars.slice(0, split).join(''), chars.slice(split).join('')].filter(Boolean).join(' ');
}

function companyName(line, text, marker) {
  // Ignore low-confidence fragments and isolated marks before the company.
  const words = line.words;
  let i = 0;
  while (i + 1 < words.length) {
    const gap = words[i + 1].bbox.x0 - words[i].bbox.x1;
    if (words[i].confidence >= 35 && gap < height(line) * 0.8) break;
    i++;
  }
  const suffix = compact(words.slice(i).map(word => word.text).join(''));
  const part = (marker.test(suffix) ? suffix : text).split(/[|/]/).find(s => marker.test(s));
  return (part || text).replace(/^会社名:?/, '').replace(/^[^(]{0,2}\)/, '')
    .replace(/^.*?(?=株式会社.{2,}$)/, '');
}

function extract(api) {
  const result = {raw: api.GetUTF8Text().trim().replace(/\n+/g, '\n')};
  if (!result.raw) return result;
  const lines = JSON.parse(api.GetJSONText()).blocks
    .flatMap(block => block.paragraphs.flatMap(p => p.lines));
  const company = /株式会社|有限会社|合同会社|合資会社|一般(?:社団|財団)法人|学校法人|医療法人|社会福祉法人|\(株\)|事務所$/;
  const role = /代表取締役(?:社長|会長)?|代表社員|取締役(?:社長|会長|工場長)?|執行役員|社長|会長|本部長|部長|副部長|課長|係長|室長|所長|主任|主査|マネージャー|リーダー|(?:アート)?ディレクター|(?:シニア)?エンジニア|デザイナー|税理士|弁護士|CEO|CTO|COO/;
  const names = [];
  for (const line of lines) {
    const text = line.text.normalize('NFKC').trim().replace(/^[|「」【】\]]+|[|「」【】\]]+$/g, '').trim();
    const s = compact(text);
    const emailPattern = /[A-Z0-9][A-Z0-9._%+-]*@[A-Z0-9.-]+\.[A-Z]{2,}/i;
    const email = text.match(emailPattern) || s.replace(/^(?:e-?)?mail:?/i, '').match(emailPattern);
    if (email) result.email ||= email[0];

    const digits = s.split(/fax/i)[0].replace(/[‐‑‒–—―ー−]/g, '-');
    const phone = digits.match(/\(?0\d{1,4}[-)]\d{1,4}-\d{4}/) ||
      digits.match(/(?:\+81-?(?:\(0\))?|\(?0)(?:[-()]?\d){9,10}(?!\d)/);
    if (phone && (phone[0].startsWith('+81') || /^0\d{9,10}$/.test(phone[0].replace(/\D/g,'')))) {
      result.tel ||= phone[0];
    }
    if (email || phone || /@|fax|https?:|www\./i.test(s)) continue;

    if (company.test(s)) {
      result.company ||= companyName(line, s, company);
      continue;
    }
    if (/東京都|北海道|(?:京都|大阪)府|.{2,3}県|[市区郡町村].*\d/.test(s)) {
      result.address ||= s.replace(/^住所:?/, '').replace(/^[T〒]?(\d{3}-\d{4})/, '〒$1 ');
      continue;
    }
    const position = s.match(role)?.[0];
    if (position) result.title ||= position;
    const department = s.replace(role, '').match(/^.{1,28}(部|課|室|支社|支店|営業所|センター|グループ|チーム)(?=$|[ァ-ヶー])/u)?.[0];
    if (department) {
      result.dept ||= department;
      continue;
    }
    if (position || line.confidence < 35) continue;
    const name = text.replace(/\s+[A-Za-z][A-Za-z. -]+$/, '');
    if (/^[\p{Script=Han}々][\p{Script=Han}々ぁ-んァ-ヶー]{1,6}$/u.test(compact(name))) names.push(line);
    if (/^[ぁ-ん]{3,14}$/.test(s)) result.kana ||= nameWithGap(line) || s;
  }
  names.sort((a, b) => height(b) - height(a));
  const best = names.length && nameWithGap(names[0]);
  if (best) result.name = best;
  return result;
}

self.onmessage = async ({data}) => {
  let last = 0;
  function report(value) {
    if (value > last) postMessage({progress: last = value});
  }
  try {
    report(0.03);
    const [core, model, image] = await Promise.all([
      TesseractCore({
        TesseractProgress: percent => report(Math.min(0.98, percent / 100)),
        printErr: line => { if (!/^(Warning: Parameter not found:|Estimating resolution|Detected \d+ diacritics)/.test(line)) console.warn(line); }
      }),
      modelBytes().then(bytes => { report(0.16); return bytes; }),
      prepareImage(data)
    ]);
    report(0.22);
    core.FS.writeFile('/jpn.traineddata', model);
    core.FS.writeFile('/input', image);
    const api = new core.TessBaseAPI();
    if (api.Init(null, 'jpn', 1) !== 0) throw new Error('読み取り機能を起動できませんでした');
    // Estimate tilt using automatic layout. Sparse mode keeps logos, QR codes
    // and the background away from the neighboring text fields.
    api.SetVariable('tessedit_pageseg_mode', '3');
    if (api.SetImageFile(1, 0)) throw new Error('画像を読み込めませんでした');
    api.FindLines();
    const angle = api.GetGradient();
    api.SetVariable('tessedit_pageseg_mode', '11');
    api.SetImageFile(1, Math.abs(angle) >= 0.005 ? angle : 0);
    report(0.3);
    if (api.Recognize(null) !== 0) throw new Error('文字を読み取れませんでした');
    const result = extract(api);
    api.End();
    report(1);
    postMessage({result});
  } catch (e) {
    postMessage({error: e.message || '名刺を読み取れませんでした'});
  }
};
