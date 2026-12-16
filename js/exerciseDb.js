/**
 * NutriSnap 運動・ストレッチ・日常活動マスターデータベース (METs準拠)
 * 消費カロリー(kcal) = METs × 体重(kg) × (時間[分] / 60) × 1.05
 */
window.NutriSnap = window.NutriSnap || {};

(function (NS) {
  const EXERCISE_DB = [
    // --- ストレッチ・ヨガ ---
    { id: 'ex_stretch_light', name: 'ストレッチ（軽め・柔軟体操）', aliases: ['ストレッチ', '柔軟', '準備体操', 'クールダウン', '朝ストレッチ', '寝る前ストレッチ'], category: 'ストレッチ・ヨガ', icon: '🧘', mets: 2.3 },
    { id: 'ex_stretch_full', name: 'しっかりストレッチ（全身・股関節・開脚）', aliases: ['ストレッチ', '全身ストレッチ', '股関節ストレッチ', '動的ストレッチ'], category: 'ストレッチ・ヨガ', icon: '🧘', mets: 2.8 },
    { id: 'ex_foam_roller', name: 'フォームローラー / 筋膜リリース', aliases: ['筋膜リリース', 'フォームローラー', 'ストレッチポール'], category: 'ストレッチ・ヨガ', icon: '🧘', mets: 2.5 },
    { id: 'ex_yoga_hatha', name: 'ヨガ（リラックス・ハタヨガ）', aliases: ['ヨガ', 'YOGA', '朝ヨガ', '夜ヨガ', 'リラックスヨガ'], category: 'ストレッチ・ヨガ', icon: '🧘', mets: 2.5 },
    { id: 'ex_yoga_power', name: 'パワーヨガ / フローヨガ・太陽礼拝', aliases: ['パワーヨガ', 'ホットヨガ', 'フローヨガ', '太陽礼拝', 'ヨガ'], category: 'ストレッチ・ヨガ', icon: '🧘', mets: 4.0 },
    { id: 'ex_pilates', name: 'ピラティス', aliases: ['ピラティス', 'マシンピラティス', 'マットピラティス'], category: 'ストレッチ・ヨガ', icon: '🧘', mets: 3.0 },
    { id: 'ex_radio_taiso', name: 'ラジオ体操（第1・第2）', aliases: ['ラジオ体操', '体操', 'みんなの体操'], category: 'ストレッチ・ヨガ', icon: '🤸', mets: 4.2 },
    { id: 'ex_taichi', name: '太極拳 / 気功', aliases: ['太極拳', '気功'], category: 'ストレッチ・ヨガ', icon: '🧘', mets: 3.0 },

    // --- ウォーキング・有酸素 ---
    { id: 'ex_walk_slow', name: '散歩・ゆっくり歩く（時速3km）', aliases: ['散歩', '歩く', 'ウォーキング', 'ぶらぶら歩き'], category: '有酸素・歩行', icon: '🚶', mets: 2.5 },
    { id: 'ex_walk_normal', name: '普通歩行・通勤通学（時速4km）', aliases: ['歩行', '歩く', '通勤', '通学', 'ウォーキング', '徒歩'], category: '有酸素・歩行', icon: '🚶', mets: 3.0 },
    { id: 'ex_walk_brisk', name: '早歩き・ウォーキング（時速5.5km）', aliases: ['ウォーキング', '早歩き', '有酸素', '散歩'], category: '有酸素・歩行', icon: '🚶', mets: 4.3 },
    { id: 'ex_walk_power', name: '速歩・パワーウォーキング（時速6.5km）', aliases: ['速歩', 'パワーウォーキング', '競歩', 'ウォーキング'], category: '有酸素・歩行', icon: '🚶', mets: 5.0 },
    { id: 'ex_jogging', name: 'ジョギング（ゆっくり・会話できるペース）', aliases: ['ジョギング', 'スロージョギング', 'ランニング', '走る'], category: '有酸素・歩行', icon: '🏃', mets: 6.0 },
    { id: 'ex_running_normal', name: 'ランニング（普通・時速8〜9km）', aliases: ['ランニング', 'マラソン', '走る', 'トレッドミル'], category: '有酸素・歩行', icon: '🏃', mets: 8.3 },
    { id: 'ex_running_fast', name: 'ランニング（速め・時速10km以上）', aliases: ['ランニング', 'ペース走', 'マラソン', '走る'], category: '有酸素・歩行', icon: '🏃', mets: 9.8 },
    { id: 'ex_stairs', name: '階段昇降（上り下り）', aliases: ['階段', '階段昇降', '階段のぼり'], category: '有酸素・歩行', icon: '🪜', mets: 4.8 },
    { id: 'ex_stepper', name: '踏み台昇降運動 / ステッパー', aliases: ['踏み台昇降', 'ステッパー', '宅トレ', '有酸素'], category: '有酸素・歩行', icon: '🪜', mets: 5.5 },
    { id: 'ex_cycling_light', name: '自転車・サイクリング（街乗り・ゆっくり）', aliases: ['自転車', 'サイクリング', 'ママチャリ', '通勤自転車'], category: '有酸素・歩行', icon: '🚴', mets: 4.0 },
    { id: 'ex_cycling_mod', name: 'サイクリング / ロードバイク（中強度）', aliases: ['サイクリング', 'ロードバイク', 'クロスバイク', '自転車'], category: '有酸素・歩行', icon: '🚴', mets: 6.8 },
    { id: 'ex_aerobike', name: 'エアロバイク / フィットネスバイク（中強度）', aliases: ['エアロバイク', 'フィットネスバイク', 'スピンバイク', 'ジム'], category: '有酸素・歩行', icon: '🚴', mets: 6.8 },
    { id: 'ex_jumprope', name: '縄跳び（普通ペース）', aliases: ['縄跳び', 'なわとび', 'エア縄跳び'], category: '有酸素・歩行', icon: '🪢', mets: 8.8 },
    { id: 'ex_aqua_walk', name: '水中ウォーキング（プール）', aliases: ['水中ウォーキング', 'プール', '水泳'], category: '有酸素・歩行', icon: '🏊', mets: 4.5 },
    { id: 'ex_swim_breast', name: '水泳（平泳ぎ・ゆったり）', aliases: ['水泳', 'プール', '平泳ぎ', 'スイミング'], category: '有酸素・歩行', icon: '🏊', mets: 5.3 },
    { id: 'ex_swim_crawl', name: '水泳（クロール・普通ペース）', aliases: ['水泳', 'プール', 'クロール', '自由形', 'スイミング'], category: '有酸素・歩行', icon: '🏊', mets: 8.3 },
    { id: 'ex_hiit', name: 'HIIT / タバタ式・バーピー', aliases: ['HIIT', 'ヒット', 'タバタ', 'バーピー', '高強度インターバル', '宅トレ'], category: '有酸素・歩行', icon: '🔥', mets: 8.5 },
    { id: 'ex_dance', name: 'フィットネスダンス / エアロビクス（YouTube宅トレ等）', aliases: ['ダンス', 'エアロビクス', '痩せるダンス', '宅トレ', 'ズンバ'], category: '有酸素・歩行', icon: '💃', mets: 6.5 },
    { id: 'ex_exergame', name: 'リングフィット / フィットボクシング', aliases: ['リングフィット', 'フィットボクシング', 'Switch', 'ゲーム運動'], category: '有酸素・歩行', icon: '🎮', mets: 5.5 },

    // --- 筋トレ ---
    { id: 'ex_bodyweight_mod', name: '自重筋トレ全般（軽〜中強度）', aliases: ['筋トレ', '自重トレ', '宅トレ', 'トレーニング'], category: '筋トレ', icon: '💪', mets: 3.8 },
    { id: 'ex_bodyweight_hard', name: '自重筋トレ（サーキット・しっかり）', aliases: ['筋トレ', 'サーキットトレーニング', '宅トレ', '高強度'], category: '筋トレ', icon: '💪', mets: 5.5 },
    { id: 'ex_abs', name: '腹筋運動 / クランチ・レッグレイズ', aliases: ['腹筋', 'クランチ', 'レッグレイズ', '筋トレ', 'お腹'], category: '筋トレ', icon: '💪', mets: 3.8 },
    { id: 'ex_plank', name: 'プランク・体幹トレーニング', aliases: ['プランク', '体幹', '体幹トレーニング', 'コアトレ', '筋トレ'], category: '筋トレ', icon: '💪', mets: 3.8 },
    { id: 'ex_squat', name: 'スクワット（自重・ワイドスクワット等）', aliases: ['スクワット', '下半身トレ', '筋トレ', '脚トレ'], category: '筋トレ', icon: '🦵', mets: 5.0 },
    { id: 'ex_pushup', name: '腕立て伏せ（プッシュアップ）', aliases: ['腕立て伏せ', '腕立て', 'プッシュアップ', '胸トレ', '筋トレ'], category: '筋トレ', icon: '💪', mets: 4.5 },
    { id: 'ex_pullup', name: '懸垂 / チンニング・ディップス', aliases: ['懸垂', 'チンニング', 'ディップス', '背中トレ', '筋トレ'], category: '筋トレ', icon: '💪', mets: 6.0 },
    { id: 'ex_gym_mod', name: 'ウエイトトレーニング（ジム・中強度）', aliases: ['ジム', 'ウエイトトレーニング', 'ダンベル', 'マシン筋トレ', 'チョコザップ', 'エニタイム'], category: '筋トレ', icon: '🏋️', mets: 4.5 },
    { id: 'ex_gym_hard', name: 'ウエイトトレーニング（ジム・高強度/フリーウエイト）', aliases: ['ジム', 'ベンチプレス', 'デッドリフト', 'フリーウエイト', 'バーベル', '筋トレ'], category: '筋トレ', icon: '🏋️', mets: 6.0 },

    // --- スポーツ ---
    { id: 'ex_tabletennis', name: '卓球', aliases: ['卓球', 'ピンポン', 'スポーツ'], category: 'スポーツ', icon: '🏓', mets: 4.0 },
    { id: 'ex_badminton', name: 'バドミントン', aliases: ['バドミントン', 'バトミントン', 'スポーツ'], category: 'スポーツ', icon: '🏸', mets: 5.5 },
    { id: 'ex_tennis', name: 'テニス', aliases: ['テニス', 'ソフトテニス', 'スポーツ'], category: 'スポーツ', icon: '🎾', mets: 6.5 },
    { id: 'ex_basketball', name: 'バスケットボール', aliases: ['バスケ', 'バスケットボール', 'スポーツ'], category: 'スポーツ', icon: '🏀', mets: 6.5 },
    { id: 'ex_soccer', name: 'サッカー / フットサル', aliases: ['サッカー', 'フットサル', 'スポーツ'], category: 'スポーツ', icon: '⚽', mets: 7.0 },
    { id: 'ex_baseball', name: '野球 / キャッチボール・バッティングセンター', aliases: ['野球', 'キャッチボール', 'バッティングセンター', 'ソフトボール'], category: 'スポーツ', icon: '⚾', mets: 4.0 },
    { id: 'ex_volleyball', name: 'バレーボール', aliases: ['バレー', 'バレーボール', 'スポーツ'], category: 'スポーツ', icon: '🏐', mets: 4.0 },
    { id: 'ex_golf_range', name: 'ゴルフ（打ちっぱなし・練習）', aliases: ['ゴルフ', '打ちっぱなし'], category: 'スポーツ', icon: '⛳', mets: 3.0 },
    { id: 'ex_golf_round', name: 'ゴルフ（ラウンド・カート利用）', aliases: ['ゴルフ', 'ラウンド'], category: 'スポーツ', icon: '⛳', mets: 3.5 },
    { id: 'ex_bowling', name: 'ボウリング', aliases: ['ボウリング', 'ボーリング'], category: 'スポーツ', icon: '🎳', mets: 3.0 },
    { id: 'ex_hiking', name: '登山 / ハイキング', aliases: ['登山', 'ハイキング', '山登り', 'トレッキング'], category: 'スポーツ', icon: '⛰️', mets: 6.0 },
    { id: 'ex_ski_snowboard', name: 'スキー / スノーボード', aliases: ['スキー', 'スノーボード', 'スノボ', 'ウィンタースポーツ'], category: 'スポーツ', icon: '🏂', mets: 5.3 },
    { id: 'ex_boxing', name: 'ボクシング / キックボクシング（サンドバッグ・ミット）', aliases: ['ボクシング', 'キックボクシング', '暗闇ボクシング', '格闘技'], category: 'スポーツ', icon: '🥊', mets: 6.0 },
    { id: 'ex_bouldering', name: 'ボルダリング / クライミング', aliases: ['ボルダリング', 'クライミング'], category: 'スポーツ', icon: '🧗', mets: 5.8 },

    // --- 日常活動・家事 ---
    { id: 'ex_cooking', name: '料理・皿洗い・キッチン片付け', aliases: ['料理', '皿洗い', '炊事', '家事'], category: '日常・家事', icon: '🍳', mets: 2.3 },
    { id: 'ex_laundry', name: '洗濯（干す・取り込む・たたむ）', aliases: ['洗濯', '家事'], category: '日常・家事', icon: '🧺', mets: 2.0 },
    { id: 'ex_cleaning', name: '掃除機かけ・床拭き掃除', aliases: ['掃除', '掃除機', '拭き掃除', '家事'], category: '日常・家事', icon: '🧹', mets: 3.3 },
    { id: 'ex_bath_clean', name: '風呂掃除・大掃除・窓拭き', aliases: ['風呂掃除', '大掃除', '窓拭き', '掃除', '家事'], category: '日常・家事', icon: '🧽', mets: 3.8 },
    { id: 'ex_shopping', name: '買い物（スーパー・ショッピング歩き）', aliases: ['買い物', 'ショッピング', '日常'], category: '日常・家事', icon: '🛒', mets: 2.3 },
    { id: 'ex_dog_walk', name: '犬の散歩', aliases: ['犬の散歩', 'ペット', '散歩'], category: '日常・家事', icon: '🐕', mets: 3.0 },
    { id: 'ex_kids_play', name: '子どもと遊ぶ（公園・活発に動く）', aliases: ['子どもと遊ぶ', '育児', '公園', '抱っこ'], category: '日常・家事', icon: '🎠', mets: 4.0 },
    { id: 'ex_gardening', name: '庭仕事・草むしり・ガーデニング', aliases: ['庭仕事', '草むしり', 'ガーデニング', '園芸'], category: '日常・家事', icon: '🌱', mets: 3.8 },
    { id: 'ex_car_wash', name: '洗車（手洗い）', aliases: ['洗車', '車'], category: '日常・家事', icon: '🚗', mets: 3.5 },
    { id: 'ex_standing_work', name: '立ち仕事・スタンディングデスク', aliases: ['立ち仕事', '立位', '接客', 'アルバイト'], category: '日常・家事', icon: '🧍', mets: 2.3 }
  ];

  /**
   * 厚生労働省メッツ式で消費カロリー(kcal)を算出
   * 消費kcal = METs × 体重(kg) × (時間[分] / 60) × 1.05
   */
  function calculateBurnedKcal(mets, weightKg, minutes) {
    const m = Math.max(0, Number(mets) || 0);
    const w = Math.max(30, Number(weightKg) || 60);
    const min = Math.max(0, Number(minutes) || 0);
    if (m <= 0 || min <= 0) return 0;
    return Math.max(1, Math.round(m * w * (min / 60) * 1.05));
  }

  /**
   * 歩数から距離(km)・歩行時間(分)・消費カロリー(kcal)を推定
   */
  function calculateStepsBurn(steps, weightKg, heightCm) {
    const st = Math.max(0, Math.round(Number(steps) || 0));
    const w = Math.max(30, Number(weightKg) || 60);
    const h = Math.max(120, Number(heightCm) || 165);
    if (st <= 0) return { steps: 0, kcal: 0, minutes: 0, distanceKm: 0 };

    const strideM = (h * 0.45) / 100;
    const distanceKm = Math.round(((st * strideM) / 1000) * 100) / 100;
    const minutes = Math.max(1, Math.round(st / 100)); // 標準歩行 100歩/分目安
    // 普通歩行(3.0 METs)相当の活動消費係数（体重補正あり：60kg・1万歩で約330〜350kcal目安）
    const kcal = Math.max(1, Math.round(st * 0.035 * (w / 60)));
    return { steps: st, kcal, minutes, distanceKm };
  }

  /**
   * 2点間の距離(km)をHaversine式で算出（GPX取込用）
   */
  function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /**
   * TCX / GPX / CSV ワークアウトファイルを解析して運動データを返す
   */
  function parseWorkoutFile(fileName, content, weightKg) {
    const text = String(content || '').trim();
    if (!text) throw new Error('ファイルの中身が空でした');
    const lowerName = String(fileName || '').toLowerCase();
    const w = Math.max(30, Number(weightKg) || 60);

    // 1. TCX (Training Center XML — Huawei / Google Fit / Garmin等)
    if (lowerName.endsWith('.tcx') || /<TrainingCenterDatabase/i.test(text)) {
      const parser = new DOMParser();
      const doc = parser.parseFromString(text, 'application/xml');
      const activity = doc.querySelector('Activity');
      const sport = (activity && activity.getAttribute('Sport')) || 'ワークアウト';
      const sportLabelMap = {
        Running: 'ランニング（TCX取込）',
        Walking: 'ウォーキング（TCX取込）',
        Biking: 'サイクリング（TCX取込）',
        Cycling: 'サイクリング（TCX取込）',
        Other: 'ワークアウト（TCX取込）'
      };
      const laps = Array.from(doc.querySelectorAll('Lap'));
      let totalSec = 0;
      let totalKcal = 0;
      let totalDistM = 0;
      laps.forEach((lap) => {
        const s = lap.querySelector('TotalTimeSeconds');
        const c = lap.querySelector('Calories');
        const d = lap.querySelector('DistanceMeters');
        if (s) totalSec += parseFloat(s.textContent) || 0;
        if (c) totalKcal += parseFloat(c.textContent) || 0;
        if (d) totalDistM += parseFloat(d.textContent) || 0;
      });
      const minutes = Math.max(1, Math.round(totalSec / 60));
      const distKm = Math.round((totalDistM / 1000) * 100) / 100;
      const mets = /Running/i.test(sport) ? 8.3 : /Bik|Cycl/i.test(sport) ? 6.0 : 4.3;
      const kcal = totalKcal > 0 ? Math.round(totalKcal) : calculateBurnedKcal(mets, w, minutes);
      const startEl = doc.querySelector('Activity > Id') || doc.querySelector('Lap');
      let timeStr = '';
      if (startEl) {
        const iso = startEl.getAttribute ? startEl.getAttribute('StartTime') || startEl.textContent : startEl.textContent;
        const dt = new Date(iso);
        if (!isNaN(dt.getTime())) {
          timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
        }
      }
      return {
        name: sportLabelMap[sport] || `${sport}（TCX取込）`,
        minutes,
        kcal,
        mets,
        time: timeStr,
        memo: distKm > 0 ? `TCX取込 ・ 距離 ${distKm}km` : 'TCXワークアウト取込',
        category: '有酸素・歩行',
        icon: /Running/i.test(sport) ? '🏃' : /Bik|Cycl/i.test(sport) ? '🚴' : '🚶'
      };
    }

    // 2. GPX (GPSログ — Huaweiヘルスケア / Strava / ランニングアプリ等)
    if (lowerName.endsWith('.gpx') || /<gpx[\s>]/i.test(text)) {
      const parser = new DOMParser();
      const doc = parser.parseFromString(text, 'application/xml');
      const nameEl = doc.querySelector('trk > name') || doc.querySelector('metadata > name');
      const typeEl = doc.querySelector('trk > type');
      const pts = Array.from(doc.querySelectorAll('trkpt'));
      let totalKm = 0;
      let firstTime = null;
      let lastTime = null;
      for (let i = 0; i < pts.length; i++) {
        const lat = parseFloat(pts[i].getAttribute('lat'));
        const lon = parseFloat(pts[i].getAttribute('lon'));
        const tEl = pts[i].querySelector('time');
        if (tEl) {
          const t = new Date(tEl.textContent);
          if (!isNaN(t.getTime())) {
            if (!firstTime) firstTime = t;
            lastTime = t;
          }
        }
        if (i > 0) {
          const pLat = parseFloat(pts[i - 1].getAttribute('lat'));
          const pLon = parseFloat(pts[i - 1].getAttribute('lon'));
          if (!isNaN(lat) && !isNaN(lon) && !isNaN(pLat) && !isNaN(pLon)) {
            totalKm += haversineKm(pLat, pLon, lat, lon);
          }
        }
      }
      const distKm = Math.round(totalKm * 100) / 100;
      const minutes =
        firstTime && lastTime && lastTime > firstTime
          ? Math.max(1, Math.round((lastTime - firstTime) / 60000))
          : Math.max(10, Math.round(distKm * 10));
      const speedKmh = minutes > 0 ? distKm / (minutes / 60) : 5;
      const rawTitle = (nameEl && nameEl.textContent.trim()) || (typeEl && typeEl.textContent.trim()) || '';
      const isRun = /run|ラン|ジョグ/i.test(rawTitle) || (speedKmh >= 7.2 && speedKmh < 18);
      const isBike = /cycl|bike|自転車|サイクリング/i.test(rawTitle) || speedKmh >= 18;
      const mets = isBike ? 6.5 : isRun ? 8.3 : 4.3;
      const kcal = calculateBurnedKcal(mets, w, minutes);
      const timeStr = firstTime
        ? `${String(firstTime.getHours()).padStart(2, '0')}:${String(firstTime.getMinutes()).padStart(2, '0')}`
        : '';
      return {
        name: rawTitle || (isBike ? 'サイクリング（GPX取込）' : isRun ? 'ランニング（GPX取込）' : 'ウォーキング（GPX取込）'),
        minutes,
        kcal,
        mets,
        time: timeStr,
        memo: distKm > 0 ? `GPX取込 ・ 距離 ${distKm}km` : 'GPXルート取込',
        category: '有酸素・歩行',
        icon: isBike ? '🚴' : isRun ? '🏃' : '🚶'
      };
    }

    // 3. CSV (Google Fit Takeout / 日次集計CSV等)
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length >= 2) {
      const headers = lines[0].split(',').map((h) => h.replace(/^"|"$/g, '').trim().toLowerCase());
      // 最終データ行（最新日）を優先して読み取る
      const lastRow = lines[lines.length - 1].split(',').map((v) => v.replace(/^"|"$/g, '').trim());

      const findCol = (re) => headers.findIndex((h) => re.test(h));
      const kcalIdx = findCol(/calorie|kcal|カロリー|消費/);
      const stepIdx = findCol(/step|歩数/);
      const minIdx = findCol(/duration|minute|active.*min|時間|分/);
      const nameIdx = findCol(/activity|sport|type|運動|種目|name/);

      const rawKcal = kcalIdx >= 0 ? parseFloat(lastRow[kcalIdx]) || 0 : 0;
      const rawSteps = stepIdx >= 0 ? parseInt(lastRow[stepIdx], 10) || 0 : 0;
      const rawMin = minIdx >= 0 ? parseFloat(lastRow[minIdx]) || 0 : 0;
      const rawAct = nameIdx >= 0 && lastRow[nameIdx] ? lastRow[nameIdx] : '';

      if (rawKcal > 0 || rawSteps > 0) {
        const stepEst = rawSteps > 0 ? calculateStepsBurn(rawSteps, w, 165) : null;
        const kcal = rawKcal > 0 ? Math.round(rawKcal) : stepEst ? stepEst.kcal : 0;
        const minutes = rawMin > 0 ? Math.max(1, Math.round(rawMin)) : stepEst ? stepEst.minutes : 30;
        const memoParts = ['CSV取込'];
        if (rawSteps > 0) memoParts.push(`${rawSteps.toLocaleString()}歩`);
        return {
          name: rawAct || (rawSteps > 0 ? `歩数・活動記録（${rawSteps.toLocaleString()}歩）` : 'Google Fit / ヘルスケア CSV取込'),
          minutes,
          kcal,
          mets: 3.5,
          time: '',
          memo: memoParts.join(' ・ '),
          category: '有酸素・歩行',
          icon: '📊'
        };
      }
    }

    throw new Error('対応形式（GPX / TCX / Google Fit等のCSV）として読み取れませんでした');
  }

  NS.EXERCISE_DB = EXERCISE_DB;
  NS.Exercise = {
    calculateBurnedKcal,
    calculateStepsBurn,
    parseWorkoutFile
  };
})(window.NutriSnap);
