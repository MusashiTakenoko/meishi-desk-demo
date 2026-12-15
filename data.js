(() => {
  'use strict';

  const key = 'meishi-desk-v2';
  const legacyKey = 'meishi-desk-demo-v1';
  const defaultTags = ['既存顧客', '見込み顧客', 'パートナー', '展示会', 'セミナー', '要フォロー', '決裁者'];

  // IDs remain stable across releases, independent of the order of exchange.
  // ID, days ago, time, favorite, name, kana, company, department, title, email, phone, tags, notes.
  const people = [
    ['s0', 0, '10:48', true, '佐藤 健一', 'さとう けんいち', '株式会社ミライテック', '営業本部', '部長',
      'k.sato@mirai-tech.jp', '03-5550-0101', ['既存顧客', '決裁者'],
      '関西支社でも利用を検討中。月末の定例までに、20名分と50名分の追加見積もりを吉田さんにも送る。'],
    ['s2', 0, '09:32', false, '高橋 大輔', 'たかはし だいすけ', '青葉システムズ株式会社', '開発部', 'シニアエンジニア',
      'd.takahashi@aoba-sys.jp', '045-555-0123', ['パートナー'],
      '顧客マスター連携の技術窓口。検証環境が整い次第、項目の対応表を共有。'],
    ['s1', 1, '15:24', false, '鈴木 美咲', 'すずき みさき', '東都商事株式会社', '経営企画室', 'マネージャー',
      'misaki.suzuki@toto-shoji.jp', '03-5550-0112', ['見込み顧客', '要フォロー'],
      '加藤室長のご紹介。営業企画のメンバー向けに生成AI研修を検討中。半日で実施できるプログラムを希望。'],
    ['s6', 4, '16:07', true, '山本 彩', 'やまもと あや', 'サクラ広告株式会社', 'マーケティング部', 'ディレクター',
      'aya.yamamoto@sakura-ad.jp', '03-5550-0167', ['既存顧客'],
      '導入事例の取材について、広報チームに確認いただく。'],
    ['s5', 4, '11:42', false, '渡辺 直樹', 'わたなべ なおき', '株式会社クラウドブリッジ', '', '代表取締役',
      'naoki@cloudbridge.jp', '03-5550-0156', ['パートナー', '決裁者'],
      '共同セミナーの登壇を快諾。日程調整は井上さん経由で進める。'],
    ['s4', 5, '14:18', true, '伊藤 翔太', 'いとう しょうた', 'ひかり製作所株式会社', '購買部', '主任',
      's.ito@hikari-mfg.jp', '052-555-0145', ['展示会', '要フォロー'],
      '名古屋の展示会で名刺交換。新規取引の申請書を受領後、経理へ回す。'],
    ['s3', 6, '16:35', false, '田中 由美子', 'たなか ゆみこ', '株式会社ノースリンク', '人事部', '課長',
      'y.tanaka@northlink.jp', '011-555-0134', ['見込み顧客', 'セミナー'],
      '新入社員研修を来期から内製化する予定。札幌と東京をつなぐオンライン開催を希望。'],
    ['s7', 7, '12:02', true, '中村 修', 'なかむら おさむ', 'みなと物流株式会社', '情報システム部', '部長',
      'o.nakamura@minato-logi.jp', '078-555-0178', ['見込み顧客', '決裁者', '要フォロー'],
      '基幹システムの更新に合わせて検討。まずは神戸の配送センターで試したいとのこと。'],
    ['s8', 8, '10:17', false, '小林 千尋', 'こばやし ちひろ', '株式会社グリーンフィールド', '総務部', '',
      'c.kobayashi@greenfield.jp', '048-555-0189', ['展示会'], '資料送付済み。連絡はメールを希望。'],
    ['s9', 11, '15:40', false, '加藤 拓海', 'かとう たくみ', '東都商事株式会社', 'DX推進室', '室長',
      'takumi.kato@toto-shoji.jp', '03-5550-0113', ['見込み顧客', '決裁者'],
      '部門別の活用事例に関心あり。研修の具体的な内容は経営企画室の鈴木さんと相談。'],
    ['s10', 13, '13:56', false, '吉田 麻衣', 'よしだ まい', '株式会社ミライテック', 'カスタマーサクセス部', 'リーダー',
      'm.yoshida@mirai-tech.jp', '03-5550-0102', ['既存顧客'], '月次の利用状況レポートの送付先。'],
    ['s11', 15, '17:04', false, '山田 浩二', 'やまだ こうじ', '北星建設株式会社', '管理本部', '本部長',
      'k.yamada@hokusei-kensetsu.jp', '022-555-0190', ['見込み顧客', 'セミナー'],
      '現場責任者向けの研修を検討中。繁忙期を避けて日程を組む。'],
    ['s12', 18, '11:23', true, '佐々木 優', 'ささき ゆう', '株式会社ルミナスデザイン', 'デザイン部', 'アートディレクター',
      'yu@luminous-design.jp', '06-5550-0201', ['パートナー'], '導入事例ページのデザインを依頼。写真の選定は当社で行う。'],
    ['s13', 21, '10:12', false, '松本 恵', 'まつもと めぐみ', 'あさひ会計事務所', '', 'パートナー税理士',
      'matsumoto@asahi-kaikei.jp', '03-5550-0212', ['パートナー'], '顧問先向け勉強会のご相談。'],
    ['s14', 25, '14:09', false, '井上 蓮', 'いのうえ れん', '株式会社クラウドブリッジ', 'セールス部', 'アカウントエグゼクティブ',
      'ren.inoue@cloudbridge.jp', '03-5550-0157', ['パートナー'], '共催企画の窓口。告知文と申込フォームの作成を担当。'],
    ['s15', 28, '16:46', false, '木村 香織', 'きむら かおり', 'みなと物流株式会社', '経営企画部', '課長',
      'k.kimura@minato-logi.jp', '078-555-0179', ['見込み顧客'], '拠点ごとの教育コストを集計中。情報システム部にもお声がけいただく。'],
    ['s16', 34, '13:22', false, '林 大地', 'はやし だいち', '株式会社ネクストエデュ', '事業開発部', 'マネージャー',
      'd.hayashi@next-edu.jp', '03-5550-0223', ['展示会', '要フォロー'], '教育事業者向けの販売条件を確認して折り返す。'],
    ['s17', 42, '16:50', false, '清水 さくら', 'しみず さくら', 'サクラ広告株式会社', '営業部', '',
      's.shimizu@sakura-ad.jp', '03-5550-0168', ['既存顧客'], '請求書の送付先を営業部の共通アドレスへ変更済み。'],
    ['s18', 48, '11:47', false, '森 一郎', 'もり いちろう', 'ひかり製作所株式会社', '', '取締役 工場長',
      'i.mori@hikari-mfg.jp', '052-555-0146', ['決裁者', '展示会'], '工場見学の際は正門の受付で入館手続き。'],
    ['s19', 60, '15:32', false, '池田 奈々', 'いけだ なな', '株式会社グリーンフィールド', '広報部', '主任',
      'nana.ikeda@greenfield.jp', '048-555-0180', ['セミナー'], '社内報に掲載するセミナーの写真を共有済み。']
  ];

  function initialCards() {
    const now = Date.now();
    return people.map(([id, days, time, fav, name, kana, company, dept, title, email, tel, tags, memo], index) => {
      const date = new Date(now);
      date.setDate(date.getDate() - days);
      const [hour, minute] = time.split(':').map(Number);
      date.setHours(hour, minute, 0, 0);
      const createdAt = Math.min(date.getTime(), now - (index + 1) * 60000);
      return {id, name, kana, company, dept, title, email, tel, memo, createdAt,
        tags: [...tags], fav, img: 'cards/' + id + '.webp'};
    });
  }

  function readLocal(storageKey) {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey));
      if (Array.isArray(value?.cards)) return value;
    } catch {
      // Storage may be disabled in private browsing or for a local file.
    }
  }

  function initialState() {
    const originals = initialCards();
    const legacy = readLocal(legacyKey);
    const cards = legacy ? legacy.cards.map(card => {
      const base = originals.find(entry => entry.id === card.id);
      const result = {...card, tags: card.tags || [], img: card.img || ''};
      if (base && card.name === base.name && card.company === base.company) {
        result.img ||= base.img;
        if (card.email === base.email.replace(/\.jp$/, '.example.com')) result.email = base.email;
        if (card.memo === '展示会ブースで名刺交換。デモ希望。') result.memo = base.memo;
      }
      return result;
    }) : originals;
    const tags = [...new Set([...defaultTags, ...cards.flatMap(card => card.tags)])];
    return {cards, tags, profile: {name: '青木 航平', dept: '法人営業部'}};
  }

  function openDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(key, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('desk');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
    });
  }

  // Keep cards, tag names and profile as one atomic snapshot.
  function transaction(db, snapshot) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('desk', snapshot ? 'readwrite' : 'readonly');
      const store = tx.objectStore('desk');
      const request = snapshot ? store.put(snapshot, key) : store.get(key);
      tx.oncomplete = () => resolve(snapshot ? undefined : request.result);
      tx.onabort = () => reject(tx.error || new Error('名刺データを保存できませんでした。'));
    });
  }

  let db;
  async function save({cards, tags, profile}) {
    const snapshot = {cards, tags, profile};
    if (db) return transaction(db, snapshot);
    localStorage.setItem(key, JSON.stringify(snapshot));
  }

  async function load() {
    try {
      db ??= await openDatabase();
      const saved = await transaction(db);
      if (saved) return saved;
    } catch {
      db = null;
    }
    const local = readLocal(key);
    if (local && !db) return local;
    const state = local || initialState();
    try {
      await save(state);
    } catch {
      // Preserve read access even when storage is full. User saves still reject.
      db = null;
      if (!local) await save(state).catch(() => {});
    }
    return state;
  }

  window.meishiData = {load, save};
})();
