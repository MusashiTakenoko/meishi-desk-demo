(() => {
  'use strict';

  const columns = [
    ['name', '氏名'], ['kana', 'ふりがな'],
    ['company', '会社名', 'text', true],
    ['dept', '部署'], ['title', '役職'],
    ['email', 'メールアドレス', 'email', true],
    ['tel', '電話番号', 'tel', true],
    ['address', '住所', 'text', true]
  ];
  const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/\s/g, '');

  // Keep the entire camera frame, including portrait cards and notes in the margins.
  function asPhoto(source, turn = false) {
    const w = source.videoWidth || source.naturalWidth;
    const h = source.videoHeight || source.naturalHeight;
    if (!w || !h) throw new Error('Empty photo');
    const ratio = Math.min(1, 2048 / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round((turn ? h : w) * ratio));
    canvas.height = Math.max(1, Math.round((turn ? w : h) * ratio));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (turn) {
      ctx.translate(0, canvas.height);
      ctx.rotate(-Math.PI / 2);
    }
    ctx.drawImage(source, 0, 0, turn ? canvas.height : canvas.width, turn ? canvas.width : canvas.height);
    // Avoid a second lossy encode of fine print before sending it to the local worker.
    const img = canvas.toDataURL('image/jpeg', .91);
    return {img, scan: Math.max(canvas.width, canvas.height) <= 1400 ? canvas.toDataURL('image/png') : img};
  }

  window.openEditor = function (original) {
    const card = original || {};
    const initialDate = dateInput(card.createdAt ?? Date.now());
    const tags = new Set(card.tags || []);
    const choices = new Set([...state.tags, ...tags]);
    const manual = new Set();
    const auto = new Set();
    let photo = card.img || '';
    let stream, sequence = 0, dirty = false, busy = false;
    const label = original ? '変更を保存' : '登録する';
    const button = (cmd, text, glyph = '', css = 'btn') =>
      `<button type="button" class="${css}" data-editor="${cmd}">${glyph ? icon(glyph) : ''}${text}</button>`;
    const fields = columns.map(([name, title, type = 'text', wide]) =>
      `<label class="field${wide ? ' wide' : ''}">${title}<input name="${name}" type="${type}" value="${esc(card[name] || '')}" maxlength="300"></label>`
    ).join('');
    showModal(`
      <form id="editContact" autocomplete="off">
        <div class="dialog-head">
          <h2 id="modalHeading">${original ? '名刺を編集' : '名刺を登録'}</h2>
          <button type="button" class="icon-btn space" data-editor="close" aria-label="閉じる">${icon('close')}</button>
        </div>
        <div class="editor-body">
          <div class="editor-media">
            <div id="photoZone"></div>
            <input hidden id="filePhoto" type="file" accept="image/*">
            <div id="photoState" role="status"></div>
            <details id="scanOutput" hidden><summary>読み取ったテキスト</summary><pre></pre></details>
            <div class="editor-extra">
              <label class="field">登録日<input name="created" type="date" value="${initialDate}" required></label>
              <div class="field">
                <label for="newLabel">タグ</label>
                <div id="editTags"></div>
                <div class="row">
                  <input id="newLabel" type="text" placeholder="新しいタグ" maxlength="30">
                  ${button('tag', '追加', 'plus')}
                </div>
              </div>
            </div>
          </div>
          <div class="editor-fields">
            <div class="wide editor-note">氏名または会社名のどちらかを入力してください。</div>
            ${fields}
            <label class="field wide">メモ<textarea name="memo" rows="3" placeholder="商談の内容や次回の予定など">${esc(card.memo || '')}</textarea></label>
          </div>
        </div>
        <div id="editWarning" role="status" hidden></div>
        <div class="dialog-foot">
          ${button('close', 'キャンセル')}
          <button type="submit" class="btn primary">${label}</button>
        </div>
      </form>`, 'editor');

    const form = modal.querySelector('#editContact');
    const find = selector => form.querySelector(selector);
    const field = name => form.elements.namedItem(name);
    const zone = find('#photoZone');
    const status = find('#photoState');
    const output = find('#scanOutput');
    const warning = find('#editWarning');
    const pendingTag = find('#newLabel');
    const submit = find('button[type=submit]');
    const alive = n => n === sequence && modal.open && form.isConnected;

    function drawTags() {
      find('#editTags').innerHTML = Array.from(choices, tag =>
        `<button type="button" aria-pressed="${tags.has(tag)}" data-label="${esc(tag)}">${esc(tag)}</button>`
      ).join('');
    }

    function addTag() {
      const tag = pendingTag.value.trim();
      if (!tag) return;
      tags.add(tag);
      choices.add(tag);
      pendingTag.value = '';
      drawTags();
    }

    function checkDuplicate() {
      const name = normalize(field('name').value);
      const company = normalize(field('company').value);
      const email = normalize(field('email').value);
      const match = state.cards.find(c => c.id !== card.id && !c.deletedAt && (
        (email && normalize(c.email) === email) ||
        (name && company && normalize(c.name) === name && normalize(c.company) === company)
      ));
      warning.hidden = !match;
      warning.textContent = match ? `登録済みの名刺と情報が一致します（${[match.name, match.company].filter(Boolean).join(' ／ ')}）。` : '';
    }

    function drawPhoto() {
      const pick = button('pick', photo ? '画像を変更' : '画像を選択', 'upload', photo ? 'btn' : 'btn primary');
      const camera = button('camera', 'カメラ', 'camera');
      zone.innerHTML = photo ? `
        <div class="editor-photo"><img alt="名刺の写真" src="${esc(assetUrl(photo))}"></div>
        <div class="row wrap editor-tools">
          ${pick}${camera}
          <button type="button" class="icon-btn space" title="左に90度回転" aria-label="左に90度回転" data-editor="turn">${icon('restore')}</button>
          <button type="button" class="icon-btn" title="画像を外す" aria-label="画像を外す" data-editor="remove">${icon('trash')}</button>
        </div>` : `
        <div class="editor-drop">
          ${icon('cards')}
          <strong><span class="drop-wide">名刺の画像をドロップ</span><span class="drop-small">名刺の画像を読み取る</span></strong>
          <div class="row wrap">${pick}${camera}</div>
          <span>画像なしで手入力もできます</span>
        </div>`;
    }

    function stop() {
      ++sequence;
      stream?.getTracks().forEach(t => t.stop());
      stream = null;
      window.cancelBusinessCardRead?.();
      status.textContent = '';
      submit.disabled = busy;
    }

    // Replace only OCR suggestions from this session. Never overwrite a saved or edited field.
    async function setPhoto({img = '', scan} = {}) {
      stop();
      const token = sequence;
      photo = img;
      dirty = true;
      output.hidden = true;
      output.open = false;
      drawPhoto();
      for (const key of auto) field(key).value = '';
      auto.clear();
      checkDuplicate();
      if (!img) return;
      status.innerHTML = `<div class="row"><span>文字を読み取り中</span><progress max="1"></progress>${button('stop', '中止', '', 'link')}</div>`;
      const progress = status.querySelector('progress');
      try {
        const result = await window.readBusinessCard(scan, value => { progress.value = value; });
        if (!alive(token)) return;
        for (const [key] of columns) {
          if (!manual.has(key) && !field(key).value && result[key]) {
            field(key).value = result[key];
            auto.add(key);
          }
        }
        field('name').setCustomValidity('');
        status.textContent = auto.size ? '読み取り結果を入力しました。画像と照合してから保存してください。'
          : result.raw ? '読み取ったテキストを参考に入力してください。' : '文字を読み取れませんでした。手入力で登録できます。';
        output.querySelector('pre').textContent = result.raw || '';
        output.hidden = !result.raw;
        checkDuplicate();
      } catch (error) {
        if (alive(token)) status.textContent = '自動で読み取れませんでした。画像を確認しながら手入力してください。';
      }
    }

    async function loadFile(file) {
      if (!file || busy) return;
      if (!file.type.startsWith('image/')) return toast('画像ファイルを選択してください');
      stop();
      const token = sequence;
      const url = URL.createObjectURL(file);
      submit.disabled = true;
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        if (alive(token)) setPhoto(asPhoto(img));
      } catch {
        if (alive(token)) {
          drawPhoto();
          submit.disabled = false;
          status.textContent = 'この画像を開けませんでした。JPEGやPNGなどの画像をお試しください。';
        }
      } finally {
        URL.revokeObjectURL(url);
      }
    }

    async function startCamera() {
      stop();
      const token = sequence;
      zone.innerHTML = `<div class="editor-photo"><video muted playsinline autoplay></video></div>
        <div class="row editor-tools">${button('back', '戻る')}${button('capture', '撮影する', 'camera', 'btn primary space')}</div>`;
      status.textContent = 'カメラを起動しています…';
      submit.disabled = true;
      try {
        const source = await navigator.mediaDevices.getUserMedia({
          video: {facingMode: {ideal: 'environment'}, width: {ideal: 2048}, height: {ideal: 1536}}
        });
        if (!alive(token)) return source.getTracks().forEach(t => t.stop());
        stream = source;
        zone.querySelector('video').srcObject = stream;
        status.textContent = '名刺の四隅が画面に収まるように撮影してください。';
      } catch {
        if (!alive(token)) return;
        stop();
        drawPhoto();
        status.textContent = 'カメラが使えません。ブラウザのカメラの許可を確認するか、画像を選択してください。';
      }
    }

    function canClose() {
      return !busy && (!dirty || window.confirm('入力内容を破棄して閉じますか？'));
    }
    function onCancel(event) {
      if (!canClose()) event.preventDefault();
    }
    modal.addEventListener('cancel', onCancel);
    modal.addEventListener('close', () => {
      modal.removeEventListener('cancel', onCancel);
      stop();
    }, {once: true});

    form.addEventListener('click', event => {
      const btn = event.target.closest('button');
      if (!btn || busy) return;
      if (btn.hasAttribute('data-label')) {
        const tag = btn.dataset.label;
        tags.has(tag) ? tags.delete(tag) : tags.add(tag);
        btn.setAttribute('aria-pressed', tags.has(tag));
        dirty = true;
        return;
      }
      switch (btn.dataset.editor) {
        case 'close': if (canClose()) closeModal(); break;
        case 'tag': addTag(); pendingTag.focus(); break;
        case 'pick': find('#filePhoto').click(); break;
        case 'camera': startCamera(); break;
        case 'back': stop(); drawPhoto(); break;
        case 'stop': stop(); break;
        case 'remove': setPhoto(); break;
        case 'turn':
          try { setPhoto(asPhoto(find('img'), true)); }
          catch { toast('画像を回転できませんでした'); }
          break;
        case 'capture':
          try { setPhoto(asPhoto(find('video'))); }
          catch { toast('カメラの映像を確認してから撮影してください'); }
          break;
      }
    });
    form.addEventListener('input', event => {
      dirty = true;
      const key = event.target.name;
      manual.add(key);
      auto.delete(key);
      field('name').setCustomValidity('');
      checkDuplicate();
    });
    pendingTag.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        addTag();
      }
    });
    find('#filePhoto').addEventListener('change', event => {
      loadFile(event.target.files[0]);
      event.target.value = '';
    });
    form.addEventListener('dragover', event => {
      event.preventDefault();
      zone.classList.add('drag');
    });
    form.addEventListener('dragleave', event => {
      if (!form.contains(event.relatedTarget)) zone.classList.remove('drag');
    });
    form.addEventListener('drop', event => {
      event.preventDefault();
      zone.classList.remove('drag');
      loadFile(event.dataTransfer.files[0]);
    });

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy || submit.disabled) return;
      const values = Object.fromEntries([...columns, ['memo']].map(([key]) => [key, field(key).value.trim()]));
      if (!values.name && !values.company) {
        field('name').setCustomValidity('氏名または会社名を入力してください。');
        field('name').reportValidity();
        return;
      }
      busy = true;
      stop();
      addTag();
      const date = field('created').value;
      const createdAt = date === initialDate ? (card.createdAt ?? Date.now()) : new Date(date + 'T12:00:00').getTime();
      try {
        await commitCard({
          ...card, ...values, createdAt, tags: [...tags], img: photo,
          id: card.id || (crypto.randomUUID?.() ?? Date.now().toString(36)), fav: !!card.fav
        });
      } finally {
        busy = false;
        submit.disabled = false;
      }
    });
    drawPhoto();
    drawTags();
  };
})();
