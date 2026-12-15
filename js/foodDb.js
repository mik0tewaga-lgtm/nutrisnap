/**
 * NutriSnap 食品データベース & おすすめメニューマスター
 * カロリー(kcal), タンパク質(p: g), 脂質(f: g), 炭水化物(c: g), 食物繊維(fiber: g)
 */
window.NutriSnap = window.NutriSnap || {};

(function (NS) {
  const FOOD_DB = [
    // --- 主食・ごはん・パン・麺 ---
    { id: 'rice_m', name: '白ごはん（並盛 150g）', aliases: ['ごはん', 'ご飯', '白米', 'ライス'], category: '主食', unit: '1杯', kcal: 234, p: 3.8, f: 0.5, c: 55.7, fiber: 0.5 },
    { id: 'rice_s', name: '白ごはん（小盛 100g）', aliases: ['小ライス', '半ライス'], category: '主食', unit: '1杯', kcal: 156, p: 2.5, f: 0.3, c: 37.1, fiber: 0.3 },
    { id: 'rice_l', name: '白ごはん（大盛 220g）', aliases: ['大ライス', '大盛りご飯'], category: '主食', unit: '1杯', kcal: 343, p: 5.5, f: 0.7, c: 81.6, fiber: 0.7 },
    { id: 'brown_rice', name: '玄米ごはん（150g）', aliases: ['玄米', '雑穀米', 'もち麦'], category: '主食', unit: '1杯', kcal: 228, p: 4.2, f: 1.5, c: 53.4, fiber: 2.1 },
    { id: 'onigiri_salmon', name: '鮭おにぎり', aliases: ['おにぎり', 'しゃけおにぎり', '紅鮭', 'おむすび'], category: '主食', unit: '1個', kcal: 182, p: 5.6, f: 1.4, c: 37.5, fiber: 0.8 },
    { id: 'onigiri_tuna', name: 'ツナマヨおにぎり', aliases: ['ツナマヨ', 'シーチキンおにぎり'], category: '主食', unit: '1個', kcal: 228, p: 5.2, f: 6.8, c: 36.8, fiber: 0.7 },
    { id: 'onigiri_ume', name: '梅おにぎり', aliases: ['梅干しおにぎり', '昆布おにぎり'], category: '主食', unit: '1個', kcal: 168, p: 3.2, f: 0.5, c: 37.8, fiber: 1.0 },
    { id: 'toast', name: '食パン（6枚切り1枚・トースト）', aliases: ['食パン', 'トースト', 'パン'], category: '主食', unit: '1枚', kcal: 158, p: 5.6, f: 2.6, c: 28.0, fiber: 1.4 },
    { id: 'butter_toast', name: 'バタートースト（6枚切り）', aliases: ['バターパン'], category: '主食', unit: '1枚', kcal: 230, p: 5.7, f: 10.7, c: 28.1, fiber: 1.4 },
    { id: 'croissant', name: 'クロワッサン', aliases: ['デニッシュ'], category: '主食', unit: '1個', kcal: 224, p: 4.0, f: 13.4, c: 22.0, fiber: 1.0 },
    { id: 'sandwich_mix', name: 'ミックスサンドイッチ', aliases: ['サンドイッチ', 'たまごサンド', 'ハムサンド'], category: '主食', unit: '1パック', kcal: 335, p: 13.5, f: 16.2, c: 34.0, fiber: 2.1 },
    { id: 'oatmeal', name: 'オートミール（30g・調理済）', aliases: ['オーツ', 'グラノーラ'], category: '主食', unit: '1食', kcal: 105, p: 4.1, f: 1.7, c: 20.7, fiber: 2.8 },
    { id: 'soba', name: 'かけそば / ざるそば', aliases: ['そば', '蕎麦', '盛りそば'], category: '麺類', unit: '1人前', kcal: 320, p: 13.5, f: 2.1, c: 61.5, fiber: 4.2 },
    { id: 'udon', name: 'かけうどん / きつねうどん', aliases: ['うどん', 'ぶっかけうどん'], category: '麺類', unit: '1人前', kcal: 340, p: 10.2, f: 3.2, c: 67.5, fiber: 2.1 },
    { id: 'ramen_shoyu', name: '醤油ラーメン', aliases: ['ラーメン', 'らーめん', '中華そば'], category: '麺類', unit: '1杯', kcal: 540, p: 21.0, f: 14.5, c: 78.0, fiber: 3.2 },
    { id: 'ramen_tonkotsu', name: '豚骨・味噌ラーメン', aliases: ['豚骨ラーメン', '味噌ラーメン', '家系ラーメン', '二郎'], category: '麺類', unit: '1杯', kcal: 720, p: 26.0, f: 30.5, c: 82.0, fiber: 3.8 },
    { id: 'pasta_meat', name: 'ミートソースパスタ', aliases: ['パスタ', 'スパゲッティ', 'ボロネーゼ', 'ナポリタン'], category: '麺類', unit: '1人前', kcal: 625, p: 23.0, f: 18.5, c: 89.0, fiber: 4.8 },
    { id: 'pasta_carbonara', name: 'カルボナーラ', aliases: ['クリームパスタ'], category: '麺類', unit: '1人前', kcal: 760, p: 25.5, f: 35.0, c: 83.0, fiber: 3.2 },
    { id: 'yakisoba', name: 'ソース焼きそば', aliases: ['焼きそば', 'やきそば'], category: '麺類', unit: '1人前', kcal: 530, p: 15.0, f: 18.0, c: 76.0, fiber: 4.5 },

    // --- 丼・定食・カレー・外食 ---
    { id: 'gyudon', name: '牛丼（並盛）', aliases: ['牛丼', 'ぎゅうどん', '吉野家', 'すき家', '松屋'], category: '丼・定食', unit: '1杯', kcal: 655, p: 20.5, f: 21.5, c: 93.0, fiber: 2.4 },
    { id: 'oyakodon', name: '親子丼', aliases: ['おやこどん'], category: '丼・定食', unit: '1杯', kcal: 610, p: 27.5, f: 14.0, c: 91.0, fiber: 1.8 },
    { id: 'katsudon', name: 'かつ丼', aliases: ['カツ丼'], category: '丼・定食', unit: '1杯', kcal: 865, p: 31.0, f: 32.5, c: 108.0, fiber: 2.2 },
    { id: 'kaisendon', name: '海鮮丼 / 鉄火丼', aliases: ['海鮮丼', 'サーモン丼', 'マグロ丼', 'ねぎとろ丼'], category: '丼・定食', unit: '1杯', kcal: 540, p: 32.0, f: 9.5, c: 79.0, fiber: 1.8 },
    { id: 'curry_rice', name: 'カレーライス（ポーク・ビーフ）', aliases: ['カレー', 'カレーライス'], category: '丼・定食', unit: '1皿', kcal: 745, p: 19.5, f: 24.0, c: 112.0, fiber: 5.2 },
    { id: 'omurice', name: 'オムライス', aliases: ['おむらいす'], category: '丼・定食', unit: '1皿', kcal: 690, p: 21.0, f: 25.5, c: 92.0, fiber: 2.5 },
    { id: 'fried_rice', name: 'チャーハン（炒飯）', aliases: ['チャーハン', '炒飯', '焼き飯'], category: '丼・定食', unit: '1人前', kcal: 640, p: 16.5, f: 22.0, c: 91.0, fiber: 2.0 },
    { id: 'teishoku_fish', name: '焼き魚定食（サバ・サケ＋ご飯・味噌汁）', aliases: ['焼き魚定食', 'サバ定食', '鮭定食', '和定食'], category: '丼・定食', unit: '1食', kcal: 615, p: 32.5, f: 18.0, c: 78.0, fiber: 4.5 },
    { id: 'teishoku_shogayaki', name: '豚の生姜焼き定食', aliases: ['生姜焼き定食', 'しょうが焼き定食'], category: '丼・定食', unit: '1食', kcal: 750, p: 30.0, f: 27.0, c: 93.0, fiber: 4.2 },
    { id: 'teishoku_karaage', name: '唐揚げ定食', aliases: ['からあげ定食', '唐揚げ弁当'], category: '丼・定食', unit: '1食', kcal: 840, p: 33.0, f: 36.0, c: 94.0, fiber: 3.5 },
    { id: 'hamburger_set', name: 'ハンバーガー＆ポテトセット', aliases: ['マック', 'マクドナルド', 'ハンバーガーセット', 'チーズバーガーセット'], category: '外食', unit: '1セット', kcal: 790, p: 24.0, f: 36.5, c: 91.0, fiber: 4.2 },
    { id: 'burger_single', name: 'ハンバーガー / チーズバーガー', aliases: ['ハンバーガー', 'チーズバーガー', 'バーガー'], category: '外食', unit: '1個', kcal: 310, p: 15.5, f: 13.5, c: 31.5, fiber: 1.6 },
    { id: 'sushi_plate', name: '握り寿司（8貫盛り）', aliases: ['寿司', 'お寿司', 'すし', '回転寿司'], category: '外食', unit: '1人前', kcal: 460, p: 24.0, f: 7.5, c: 73.0, fiber: 1.5 },
    { id: 'pizza_slice', name: 'ピザ（マルゲリータ・2切れ）', aliases: ['ピザ', 'マルゲリータ'], category: '外食', unit: '2切れ', kcal: 410, p: 16.5, f: 15.0, c: 51.0, fiber: 2.5 },

    // --- 主菜（肉・魚・卵・大豆） ---
    { id: 'salad_chicken', name: 'サラダチキン（プレーン / ハーブ）', aliases: ['サラダチキン', '鶏むね肉', '蒸し鶏', 'チキン'], category: 'たんぱく質', unit: '1パック', kcal: 118, p: 24.5, f: 1.5, c: 1.2, fiber: 0.0 },
    { id: 'grilled_salmon', name: '焼き鮭（塩鮭 1切れ）', aliases: ['焼き鮭', '塩鮭', '鮭', 'サーモン'], category: 'たんぱく質', unit: '1切れ', kcal: 135, p: 22.0, f: 4.8, c: 0.2, fiber: 0.0 },
    { id: 'grilled_mackerel', name: 'サバの塩焼き（1切れ）', aliases: ['サバ', '鯖', 'さば塩焼き', 'サバ缶'], category: 'たんぱく質', unit: '1切れ', kcal: 235, p: 20.5, f: 16.5, c: 0.3, fiber: 0.0 },
    { id: 'chicken_teriyaki', name: '鶏の照り焼き', aliases: ['照り焼きチキン', 'チキンステーキ'], category: 'たんぱく質', unit: '1人前', kcal: 310, p: 24.0, f: 18.5, c: 11.5, fiber: 0.2 },
    { id: 'karaage_3', name: '鶏の唐揚げ（3個）', aliases: ['唐揚げ', 'からあげ', 'からあげクン', 'ファミチキ'], category: 'たんぱく質', unit: '3個', kcal: 265, p: 17.5, f: 16.5, c: 11.0, fiber: 0.4 },
    { id: 'hamburg_steak', name: 'ハンバーグ（デミ・和風）', aliases: ['ハンバーグ'], category: 'たんぱく質', unit: '1個', kcal: 365, p: 21.0, f: 22.5, c: 19.0, fiber: 1.5 },
    { id: 'shogayaki', name: '豚の生姜焼き（おかず単品）', aliases: ['生姜焼き', '豚肉炒め'], category: 'たんぱく質', unit: '1人前', kcal: 325, p: 21.5, f: 20.0, c: 13.5, fiber: 1.2 },
    { id: 'tonkatsu', name: 'とんかつ（ロース 1枚）', aliases: ['とんかつ', 'トンカツ', 'カツ'], category: 'たんぱく質', unit: '1枚', kcal: 465, p: 24.0, f: 32.0, c: 19.0, fiber: 1.1 },
    { id: 'gyoza_6', name: '焼き餃子（6個）', aliases: ['餃子', 'ぎょうざ'], category: 'たんぱく質', unit: '6個', kcal: 315, p: 12.5, f: 15.0, c: 31.5, fiber: 2.2 },
    { id: 'sashimi_assort', name: 'お刺身盛り合わせ（マグロ・サーモン等）', aliases: ['刺身', 'お刺身', 'マグロ刺身'], category: 'たんぱく質', unit: '1パック', kcal: 165, p: 26.5, f: 5.5, c: 0.5, fiber: 0.0 },
    { id: 'boiled_egg', name: 'ゆで卵 / 温泉卵', aliases: ['ゆで卵', 'ゆでたまご', '卵', 'たまご', '目玉焼き', '温泉卵'], category: 'たんぱく質', unit: '1個', kcal: 76, p: 6.4, f: 5.2, c: 0.2, fiber: 0.0 },
    { id: 'tamagoyaki', name: '卵焼き（2切れ）', aliases: ['卵焼き', 'だし巻き卵', 'スクランブルエッグ'], category: 'たんぱく質', unit: '2切れ', kcal: 130, p: 7.8, f: 8.5, c: 5.2, fiber: 0.0 },
    { id: 'natto', name: '納豆（1パック・タレ込）', aliases: ['納豆', 'なっとう'], category: 'たんぱく質', unit: '1パック', kcal: 102, p: 8.3, f: 4.8, c: 7.4, fiber: 3.4 },
    { id: 'tofu_hiyayakko', name: '冷奴（絹ごし豆腐 150g）', aliases: ['豆腐', '冷奴', 'ひややっこ', '湯豆腐'], category: 'たんぱく質', unit: '1丁(小)', kcal: 88, p: 7.8, f: 4.6, c: 3.5, fiber: 0.6 },
    { id: 'protein_shake', name: 'プロテインドリンク（1杯）', aliases: ['プロテイン', 'ザバス', 'SAVAS', 'ホエイプロテイン'], category: 'たんぱく質', unit: '1杯', kcal: 115, p: 21.0, f: 1.2, c: 5.5, fiber: 0.5 },

    // --- 副菜・サラダ・汁物 ---
    { id: 'green_salad', name: 'グリーンサラダ（ドレッシング込）', aliases: ['サラダ', '生野菜', 'キャベツサラダ', 'レタス'], category: '野菜・汁物', unit: '1皿', kcal: 68, p: 1.8, f: 4.0, c: 6.5, fiber: 2.6 },
    { id: 'chicken_salad', name: 'チキン＆ブロッコリーのパワーサラダ', aliases: ['チキンサラダ', 'シーザーサラダ', 'たんぱく質サラダ'], category: '野菜・汁物', unit: '1皿', kcal: 185, p: 19.5, f: 7.5, c: 10.5, fiber: 3.8 },
    { id: 'potato_salad', name: 'ポテトサラダ', aliases: ['ポテサラ'], category: '野菜・汁物', unit: '1小鉢', kcal: 155, p: 3.0, f: 9.8, c: 14.5, fiber: 1.8 },
    { id: 'broccoli', name: '茹でブロッコリー（80g）', aliases: ['ブロッコリー'], category: '野菜・汁物', unit: '1皿', kcal: 30, p: 3.4, f: 0.4, c: 4.5, fiber: 3.5 },
    { id: 'miso_soup', name: '味噌汁（わかめ・豆腐）', aliases: ['味噌汁', 'みそ汁', 'お味噌汁', 'おみそ汁'], category: '野菜・汁物', unit: '1杯', kcal: 54, p: 3.6, f: 1.6, c: 6.2, fiber: 1.4 },
    { id: 'tonjiru', name: '豚汁（具だくさん）', aliases: ['豚汁', 'とんじる'], category: '野菜・汁物', unit: '1杯', kcal: 165, p: 9.5, f: 8.2, c: 13.5, fiber: 3.2 },
    { id: 'minestrone', name: '具だくさんミネストローネ / 野菜スープ', aliases: ['スープ', '野菜スープ', 'ミネストローネ', 'クラムチャウダー'], category: '野菜・汁物', unit: '1杯', kcal: 112, p: 4.2, f: 3.2, c: 17.5, fiber: 3.6 },
    { id: 'horenso_ohitashi', name: 'ほうれん草のおひたし / ひじき煮', aliases: ['おひたし', 'ほうれん草', 'ひじき', 'きんぴら', '副菜'], category: '野菜・汁物', unit: '1小鉢', kcal: 48, p: 2.8, f: 1.2, c: 6.8, fiber: 2.8 },
    { id: 'edamame', name: '枝豆（1小鉢）', aliases: ['枝豆', 'えだまめ'], category: '野菜・汁物', unit: '1小鉢', kcal: 95, p: 8.5, f: 4.5, c: 6.8, fiber: 3.8 },
    { id: 'kimchi', name: 'キムチ（50g）', aliases: ['キムチ', '漬物'], category: '野菜・汁物', unit: '1小鉢', kcal: 24, p: 1.3, f: 0.2, c: 4.2, fiber: 1.5 },
    { id: 'yasai_itame', name: '肉野菜炒め', aliases: ['野菜炒め', 'レバニラ'], category: '野菜・汁物', unit: '1皿', kcal: 245, p: 12.5, f: 16.0, c: 13.0, fiber: 4.5 },

    // --- 果物・乳製品・間食・飲み物 ---
    { id: 'banana', name: 'バナナ（1本）', aliases: ['バナナ', 'ばなな'], category: '間食・飲み物', unit: '1本', kcal: 86, p: 1.1, f: 0.2, c: 22.5, fiber: 1.1 },
    { id: 'apple', name: 'りんご（1/2個）', aliases: ['りんご', 'リンゴ', 'フルーツ', 'みかん', 'キウイ'], category: '間食・飲み物', unit: '1/2個', kcal: 72, p: 0.3, f: 0.2, c: 19.5, fiber: 2.2 },
    { id: 'greek_yogurt', name: 'ギリシャヨーグルト（オイコス等・無糖/加糖）', aliases: ['オイコス', 'ギリシャヨーグルト', 'プロテインヨーグルト'], category: '間食・飲み物', unit: '1個', kcal: 92, p: 10.2, f: 0.0, c: 12.2, fiber: 0.0 },
    { id: 'yogurt', name: 'プレーンヨーグルト（100g）', aliases: ['ヨーグルト'], category: '間食・飲み物', unit: '1杯', kcal: 62, p: 3.6, f: 3.0, c: 4.9, fiber: 0.0 },
    { id: 'nuts', name: '素焼きミックスナッツ（25g）', aliases: ['ナッツ', 'アーモンド', 'くるみ'], category: '間食・飲み物', unit: '1袋', kcal: 158, p: 5.0, f: 13.8, c: 4.8, fiber: 2.4 },
    { id: 'protein_bar', name: 'プロテインバー（1本）', aliases: ['一本満足', 'プロテインバー', 'ソイジョイ'], category: '間食・飲み物', unit: '1本', kcal: 185, p: 15.5, f: 8.5, c: 12.5, fiber: 2.0 },
    { id: 'chocolate', name: 'チョコレート（5粒・約25g）', aliases: ['チョコ', 'チョコレート', 'ハイカカオ'], category: '間食・飲み物', unit: '25g', kcal: 140, p: 1.8, f: 8.8, c: 13.8, fiber: 1.2 },
    { id: 'shortcake', name: 'ショートケーキ / チーズケーキ', aliases: ['ケーキ', 'スイーツ', 'シュークリーム', 'プリン', 'ドーナツ'], category: '間食・飲み物', unit: '1個', kcal: 315, p: 5.5, f: 19.5, c: 30.0, fiber: 0.5 },
    { id: 'ice_cream', name: 'バニラアイスクリーム（1カップ）', aliases: ['アイス', 'アイスクリーム', 'ソフトクリーム'], category: '間食・飲み物', unit: '1個', kcal: 235, p: 4.2, f: 12.5, c: 26.8, fiber: 0.0 },
    { id: 'potato_chips', name: 'ポテトチップス（1袋 60g）', aliases: ['ポテチ', 'ポテトチップス', 'スナック菓子'], category: '間食・飲み物', unit: '1袋', kcal: 336, p: 2.8, f: 21.5, c: 32.8, fiber: 2.6 },
    { id: 'cafe_latte', name: 'カフェラテ（無糖 Mサイズ）', aliases: ['カフェラテ', 'ラテ', 'ミルクコーヒー', 'カフェオレ'], category: '間食・飲み物', unit: '1杯', kcal: 120, p: 6.2, f: 6.5, c: 9.2, fiber: 0.0 },
    { id: 'black_coffee', name: 'ブラックコーヒー / お茶', aliases: ['コーヒー', 'ブラックコーヒー', '緑茶', '烏龍茶', '麦茶', '水'], category: '間食・飲み物', unit: '1杯', kcal: 4, p: 0.2, f: 0.0, c: 0.7, fiber: 0.0 },
    { id: 'soy_milk', name: '調製豆乳（200ml）', aliases: ['豆乳', '牛乳', 'ミルク', 'キッコーマン'], category: '間食・飲み物', unit: '1本', kcal: 118, p: 7.2, f: 6.2, c: 8.5, fiber: 0.4 },
    { id: 'beer_350', name: 'ビール（350ml缶）', aliases: ['ビール', '生ビール', 'チューハイ', 'ハイボール', 'アサヒ', 'キリン'], category: '間食・飲み物', unit: '1缶', kcal: 140, p: 1.1, f: 0.0, c: 10.8, fiber: 0.0 },

    // --- ヤマザキパン（山崎製パン）定番 ---
    { id: 'ymz_lunch_peanut', name: 'ヤマザキ ランチパック（ピーナッツ・2枚入）', aliases: ['ヤマザキパン', '山崎製パン', 'ランチパック', 'ピーナッツパン'], brand: 'ヤマザキ', category: '市販パン', unit: '1袋(2枚)', kcal: 332, p: 9.0, f: 16.0, c: 38.0, fiber: 1.8 },
    { id: 'ymz_lunch_egg', name: 'ヤマザキ ランチパック（たまご・2枚入）', aliases: ['ヤマザキパン', '山崎製パン', 'ランチパック', 'たまごパン'], brand: 'ヤマザキ', category: '市販パン', unit: '1袋(2枚)', kcal: 304, p: 9.8, f: 13.4, c: 36.2, fiber: 1.4 },
    { id: 'ymz_lunch_tuna', name: 'ヤマザキ ランチパック（ツナマヨネーズ・2枚入）', aliases: ['ヤマザキパン', '山崎製パン', 'ランチパック', 'ツナマヨパン'], brand: 'ヤマザキ', category: '市販パン', unit: '1袋(2枚)', kcal: 274, p: 9.4, f: 10.2, c: 36.4, fiber: 1.4 },
    { id: 'ymz_royal_6', name: 'ヤマザキ ロイヤルブレッド（6枚切・1枚）', aliases: ['ヤマザキパン', '山崎製パン', '食パン', 'ロイヤルブレッド'], brand: 'ヤマザキ', category: '市販パン', unit: '1枚', kcal: 163, p: 5.5, f: 2.8, c: 28.9, fiber: 1.3 },
    { id: 'ymz_double_soft', name: 'ヤマザキ ダブルソフト（1枚）', aliases: ['ヤマザキパン', '山崎製パン', '食パン', 'ダブルソフト'], brand: 'ヤマザキ', category: '市販パン', unit: '1枚', kcal: 171, p: 5.4, f: 3.6, c: 29.2, fiber: 1.2 },
    { id: 'ymz_usukawa_cream', name: 'ヤマザキ 薄皮クリームパン（1個）', aliases: ['ヤマザキパン', '山崎製パン', '薄皮', '薄皮ミニパン', 'クリームパン'], brand: 'ヤマザキ', category: '市販パン', unit: '1個', kcal: 108, p: 2.6, f: 2.9, c: 17.8, fiber: 0.4 },
    { id: 'ymz_usukawa_an', name: 'ヤマザキ 薄皮つぶあんぱん（1個）', aliases: ['ヤマザキパン', '山崎製パン', '薄皮', 'あんぱん', 'つぶあんぱん'], brand: 'ヤマザキ', category: '市販パン', unit: '1個', kcal: 121, p: 3.1, f: 1.2, c: 24.4, fiber: 1.1 },
    { id: 'ymz_nice_stick', name: 'ヤマザキ ナイススティック', aliases: ['ヤマザキパン', '山崎製パン', 'ナイススティック', '菓子パン'], brand: 'ヤマザキ', category: '市販パン', unit: '1個', kcal: 423, p: 7.4, f: 18.8, c: 56.0, fiber: 1.3 },
    { id: 'ymz_melon', name: 'ヤマザキ 大きなメロンパン', aliases: ['ヤマザキパン', '山崎製パン', 'メロンパン', '菓子パン'], brand: 'ヤマザキ', category: '市販パン', unit: '1個', kcal: 428, p: 8.6, f: 13.0, c: 69.2, fiber: 1.6 },
    { id: 'ymz_cheese_mushi', name: 'ヤマザキ 北海道チーズ蒸しケーキ', aliases: ['ヤマザキパン', '山崎製パン', 'チーズ蒸しケーキ', '蒸しパン'], brand: 'ヤマザキ', category: '市販パン', unit: '1個', kcal: 325, p: 7.1, f: 14.5, c: 41.5, fiber: 0.5 },
    { id: 'ymz_marugoto_banana', name: 'ヤマザキ まるごとバナナ', aliases: ['ヤマザキパン', '山崎製パン', 'まるごとバナナ', 'スイーツ'], brand: 'ヤマザキ', category: '市販パン', unit: '1個', kcal: 422, p: 6.4, f: 20.8, c: 52.3, fiber: 1.4 },
    { id: 'ymz_mini_snack', name: 'ヤマザキ ミニスナックゴールド', aliases: ['ヤマザキパン', '山崎製パン', 'ミニスナックゴールド', 'デニッシュ'], brand: 'ヤマザキ', category: '市販パン', unit: '1個', kcal: 540, p: 9.2, f: 26.8, c: 65.4, fiber: 1.5 },
    { id: 'ymz_white_danish', name: 'ヤマザキ ホワイトデニッシュショコラ', aliases: ['ヤマザキパン', '山崎製パン', 'ホワイトデニッシュ', 'デニッシュショコラ', 'チョコデニッシュ'], brand: 'ヤマザキ', category: '市販パン', unit: '1個', kcal: 396, p: 6.5, f: 24.8, c: 36.8, fiber: 1.4 },
    { id: 'ymz_koppe_jam', name: 'ヤマザキ コッペパン（ジャム＆マーガリン）', aliases: ['ヤマザキパン', '山崎製パン', 'コッペパン', 'ジャムマーガリン'], brand: 'ヤマザキ', category: '市販パン', unit: '1個', kcal: 465, p: 9.2, f: 16.5, c: 70.2, fiber: 1.8 },
    { id: 'ymz_koppe_an', name: 'ヤマザキ コッペパン（つぶあん＆マーガリン）', aliases: ['ヤマザキパン', '山崎製パン', 'コッペパン', 'あんマーガリン'], brand: 'ヤマザキ', category: '市販パン', unit: '1個', kcal: 482, p: 11.4, f: 15.2, c: 75.0, fiber: 3.1 },
    { id: 'ymz_sweet_boule', name: 'ヤマザキ スイートブール', aliases: ['ヤマザキパン', '山崎製パン', 'スイートブール', '帽子パン'], brand: 'ヤマザキ', category: '市販パン', unit: '1個', kcal: 468, p: 10.6, f: 14.5, c: 73.8, fiber: 1.4 },
    { id: 'ymz_apple_pie', name: 'ヤマザキ アップルパイ', aliases: ['ヤマザキパン', '山崎製パン', 'アップルパイ'], brand: 'ヤマザキ', category: '市販パン', unit: '1個', kcal: 446, p: 5.5, f: 23.0, c: 54.4, fiber: 1.6 },
    { id: 'ymz_rose_net', name: 'ヤマザキ ローズネットクッキー', aliases: ['ヤマザキパン', '山崎製パン', 'ローズネットクッキー', 'ドーナツ'], brand: 'ヤマザキ', category: '市販パン', unit: '1個', kcal: 512, p: 4.8, f: 30.2, c: 55.4, fiber: 1.0 },
    { id: 'ymz_choco_chip_stick', name: 'ヤマザキ チョコチップスナック（1本）', aliases: ['ヤマザキパン', '山崎製パン', 'スナックパン', 'スティックパン'], brand: 'ヤマザキ', category: '市販パン', unit: '1本', kcal: 102, p: 2.3, f: 3.5, c: 15.4, fiber: 0.4 },
    { id: 'ymz_lunch_ham', name: 'ヤマザキ ランチパック（ハム＆マヨネーズ・2枚入）', aliases: ['ヤマザキパン', '山崎製パン', 'ランチパック', 'ハムマヨ'], brand: 'ヤマザキ', category: '市販パン', unit: '1袋(2枚)', kcal: 248, p: 8.4, f: 9.0, c: 33.4, fiber: 1.2 },
    { id: 'pasco_chojuku_6', name: 'パスコ(Pasco) 超熟 食パン（6枚切・1枚）', aliases: ['パスコ', 'Pasco', '超熟', '食パン'], brand: '市販パン', category: '市販パン', unit: '1枚', kcal: 159, p: 5.4, f: 2.5, c: 28.8, fiber: 1.5 },
    { id: 'fujipan_neo_butter', name: 'フジパン ネオバターロール（1個）', aliases: ['フジパン', 'ネオバターロール', 'バターロール', 'ロールパン'], brand: '市販パン', category: '市販パン', unit: '1個', kcal: 162, p: 3.3, f: 7.4, c: 20.6, fiber: 0.6 },
    { id: 'curry_pan', name: 'カレーパン（市販・コンビニ）', aliases: ['カレーパン', '揚げパン', '惣菜パン'], brand: '市販パン', category: '市販パン', unit: '1個', kcal: 348, p: 7.8, f: 17.5, c: 40.2, fiber: 2.1 },
    { id: 'yakisoba_pan', name: '焼きそばパン（市販・コンビニ）', aliases: ['焼きそばパン', 'やきそばパン', '惣菜パン'], brand: '市販パン', category: '市販パン', unit: '1個', kcal: 335, p: 9.2, f: 11.4, c: 49.0, fiber: 2.3 },
    { id: 'shio_pan', name: '塩パン / 塩バターパン', aliases: ['塩パン', '塩バターパン'], brand: '市販パン', category: '市販パン', unit: '1個', kcal: 245, p: 5.2, f: 12.2, c: 28.6, fiber: 1.0 },
    { id: 'choco_cornet', name: 'チョココロネ', aliases: ['チョココロネ', '菓子パン'], brand: '市販パン', category: '市販パン', unit: '1個', kcal: 285, p: 6.4, f: 9.5, c: 43.5, fiber: 1.2 },
    { id: 'sausage_pan', name: 'あらびきソーセージパン / ウインナーロール', aliases: ['ソーセージパン', 'ウインナーパン', '惣菜パン'], brand: '市販パン', category: '市販パン', unit: '1個', kcal: 295, p: 8.8, f: 15.8, c: 29.4, fiber: 1.1 },
    { id: 'misdo_ponde', name: 'ミスタードーナツ ポン・デ・リング', aliases: ['ミスド', 'ミスタードーナツ', 'ポンデリング', 'ドーナツ'], brand: '外食チェーン', category: '間食・飲み物', unit: '1個', kcal: 217, p: 1.4, f: 11.6, c: 26.6, fiber: 0.3 },
    { id: 'misdo_old', name: 'ミスタードーナツ オールドファッション', aliases: ['ミスド', 'ミスタードーナツ', 'オールドファッション', 'ドーナツ'], brand: '外食チェーン', category: '間食・飲み物', unit: '1個', kcal: 293, p: 3.1, f: 17.7, c: 30.2, fiber: 0.7 },
    { id: 'base_bread_choco', name: 'BASE BREAD ベースブレッド（チョコレート）', aliases: ['ベースブレッド', '完全栄養パン', 'BASE FOOD'], brand: '市販パン', category: '市販パン', unit: '1袋', kcal: 255, p: 13.5, f: 8.8, c: 32.0, fiber: 3.3 },
    { id: 'base_bread_maple', name: 'BASE BREAD ベースブレッド（メープル）', aliases: ['ベースブレッド', '完全栄養パン', 'BASE FOOD'], brand: '市販パン', category: '市販パン', unit: '1袋', kcal: 264, p: 13.5, f: 8.2, c: 35.8, fiber: 3.3 },

    // --- セブン-イレブン定番 ---
    { id: 'sev_onigiri_salmon', name: 'セブン-イレブン 手巻おにぎり 紅しゃけ', aliases: ['セブン', 'セブンイレブン', '711', 'おにぎり', '鮭おにぎり'], brand: 'セブン', category: 'コンビニ', unit: '1個', kcal: 185, p: 6.1, f: 1.8, c: 36.8, fiber: 1.2 },
    { id: 'sev_onigiri_tuna', name: 'セブン-イレブン 手巻おにぎり ツナマヨネーズ', aliases: ['セブン', 'セブンイレブン', '711', 'ツナマヨ'], brand: 'セブン', category: 'コンビニ', unit: '1個', kcal: 242, p: 5.5, f: 8.2, c: 37.0, fiber: 1.0 },
    { id: 'sev_nanachiki', name: 'セブン-イレブン ななチキ', aliases: ['セブン', 'セブンイレブン', 'ななチキ', 'フライドチキン', 'ホットスナック'], brand: 'セブン', category: 'コンビニ', unit: '1個', kcal: 215, p: 13.8, f: 13.6, c: 9.4, fiber: 0.2 },
    { id: 'sev_salad_chicken', name: 'セブンプレミアム サラダチキン（プレーン）', aliases: ['セブン', 'セブンイレブン', 'サラダチキン'], brand: 'セブン', category: 'コンビニ', unit: '1パック', kcal: 114, p: 24.1, f: 1.5, c: 1.0, fiber: 0.0 },
    { id: 'sev_protein_roll', name: 'セブン たんぱく質が摂れるチキン＆チリ（ロールパン）', aliases: ['セブン', 'セブンイレブン', 'たんぱく質が摂れる', 'チキンロール'], brand: 'セブン', category: 'コンビニ', unit: '1個', kcal: 292, p: 25.6, f: 8.4, c: 30.8, fiber: 4.5 },
    { id: 'sev_protein_egg', name: 'セブン たんぱく質が摂れるローストチキン＆たまご', aliases: ['セブン', 'セブンイレブン', 'たんぱく質が摂れる', 'サンドイッチ'], brand: 'セブン', category: 'コンビニ', unit: '1個', kcal: 315, p: 26.8, f: 12.2, c: 26.2, fiber: 3.4 },
    { id: 'sev_burrito', name: 'セブン-イレブン ブリトー ハム＆チーズ', aliases: ['セブン', 'セブンイレブン', 'ブリトー'], brand: 'セブン', category: 'コンビニ', unit: '1個', kcal: 278, p: 13.2, f: 12.5, c: 28.8, fiber: 1.2 },
    { id: 'sev_soba', name: 'セブン-イレブン ざるそば', aliases: ['セブン', 'セブンイレブン', 'そば', '蕎麦'], brand: 'セブン', category: 'コンビニ', unit: '1食', kcal: 338, p: 14.5, f: 2.2, c: 67.2, fiber: 4.2 },
    { id: 'sev_tanmen', name: 'セブン-イレブン 1/2日分の野菜 旨塩タンメン', aliases: ['セブン', 'セブンイレブン', 'タンメン', '野菜ラーメン'], brand: 'セブン', category: 'コンビニ', unit: '1食', kcal: 465, p: 20.5, f: 11.2, c: 73.5, fiber: 6.8 },
    { id: 'sev_gold_hamburg', name: 'セブンプレミアムゴールド 金のハンバーグ', aliases: ['セブン', 'セブンイレブン', '金のハンバーグ', 'ハンバーグ'], brand: 'セブン', category: 'コンビニ', unit: '1袋', kcal: 418, p: 20.8, f: 28.5, c: 20.2, fiber: 1.4 },

    // --- ファミリーマート定番 ---
    { id: 'fm_famichiki', name: 'ファミリーマート ファミチキ（骨なし）', aliases: ['ファミマ', 'ファミリーマート', 'ファミチキ', 'フライドチキン'], brand: 'ファミマ', category: 'コンビニ', unit: '1個', kcal: 252, p: 12.8, f: 15.8, c: 14.8, fiber: 0.3 },
    { id: 'fm_crispy_chicken', name: 'ファミリーマート クリスピーチキン（プレーン）', aliases: ['ファミマ', 'ファミリーマート', 'クリスピーチキン'], brand: 'ファミマ', category: 'コンビニ', unit: '1個', kcal: 158, p: 14.5, f: 7.2, c: 8.8, fiber: 0.2 },
    { id: 'fm_onigiri_salmon', name: 'ファミリーマート 直巻 焼しゃけおむすび', aliases: ['ファミマ', 'ファミリーマート', 'おにぎり', '鮭'], brand: 'ファミマ', category: 'コンビニ', unit: '1個', kcal: 186, p: 5.8, f: 1.6, c: 37.5, fiber: 0.9 },
    { id: 'fm_onigiri_barley', name: 'ファミリーマート スーパー大麦 梅ゆかりおむすび', aliases: ['ファミマ', 'ファミリーマート', 'スーパー大麦', 'おにぎり'], brand: 'ファミマ', category: 'コンビニ', unit: '1個', kcal: 174, p: 3.8, f: 0.8, c: 39.2, fiber: 3.1 },
    { id: 'fm_salad_chicken', name: 'ファミマル 国産鶏サラダチキン（3種のハーブ＆スパイス）', aliases: ['ファミマ', 'ファミリーマート', 'ファミマル', 'サラダチキン'], brand: 'ファミマ', category: 'コンビニ', unit: '1パック', kcal: 121, p: 24.8, f: 1.6, c: 1.8, fiber: 0.2 },
    { id: 'fm_grill_chicken', name: 'ファミマ たんぱく質が摂れるグリルチキン（ブラックペッパー）', aliases: ['ファミマ', 'ファミリーマート', 'グリルチキン', 'たんぱく質'], brand: 'ファミマ', category: 'コンビニ', unit: '1本', kcal: 126, p: 21.5, f: 3.5, c: 2.1, fiber: 0.1 },
    { id: 'fm_yakitori_shio', name: 'ファミリーマート 炭火焼きとり（もも塩）', aliases: ['ファミマ', 'ファミリーマート', '焼き鳥', 'やきとり'], brand: 'ファミマ', category: 'コンビニ', unit: '1本', kcal: 108, p: 11.2, f: 6.5, c: 1.1, fiber: 0.0 },
    { id: 'fm_choux', name: 'ファミリーマート 濃厚カスタードシュー', aliases: ['ファミマ', 'ファミリーマート', 'シュークリーム', 'スイーツ'], brand: 'ファミマ', category: 'コンビニ', unit: '1個', kcal: 238, p: 5.2, f: 15.6, c: 19.4, fiber: 0.2 },

    // --- ローソン定番 ---
    { id: 'lw_karaagekun_reg', name: 'ローソン からあげクン（レギュラー 5個入）', aliases: ['ローソン', 'LAWSON', 'からあげクン', '唐揚げ'], brand: 'ローソン', category: 'コンビニ', unit: '1箱(5個)', kcal: 220, p: 14.2, f: 14.5, c: 8.2, fiber: 0.2 },
    { id: 'lw_karaagekun_red', name: 'ローソン からあげクン（レッド 5個入）', aliases: ['ローソン', 'LAWSON', 'からあげクン', '唐揚げ'], brand: 'ローソン', category: 'コンビニ', unit: '1箱(5個)', kcal: 230, p: 14.5, f: 15.2, c: 8.8, fiber: 0.3 },
    { id: 'lw_lchiki', name: 'ローソン Lチキ（レギュラー）', aliases: ['ローソン', 'LAWSON', 'Lチキ', 'エルチキ', 'チキン'], brand: 'ローソン', category: 'コンビニ', unit: '1個', kcal: 272, p: 13.6, f: 17.8, c: 14.4, fiber: 0.3 },
    { id: 'lw_bran_bread', name: 'ローソン NL ブランパン（2個入）', aliases: ['ローソン', 'LAWSON', 'ブランパン', '低糖質パン', 'ナチュラルローソン'], brand: 'ローソン', category: 'コンビニ', unit: '2個', kcal: 130, p: 10.8, f: 4.8, c: 15.6, fiber: 11.2 },
    { id: 'lw_salad_chicken', name: 'ローソン サラダチキン（プレーン）', aliases: ['ローソン', 'LAWSON', 'サラダチキン'], brand: 'ローソン', category: 'コンビニ', unit: '1パック', kcal: 120, p: 24.4, f: 1.7, c: 1.8, fiber: 0.0 },
    { id: 'lw_rollcake', name: 'ローソン プレミアムロールケーキ', aliases: ['ローソン', 'LAWSON', 'ロールケーキ', 'ウチカフェ', 'スイーツ'], brand: 'ローソン', category: 'コンビニ', unit: '1個', kcal: 218, p: 3.8, f: 16.5, c: 13.8, fiber: 0.2 },
    { id: 'lw_green_smoothie', name: 'ローソン NL グリーンスムージー（200g）', aliases: ['ローソン', 'LAWSON', 'グリーンスムージー', 'スムージー', '野菜ジュース'], brand: 'ローソン', category: 'コンビニ', unit: '1本', kcal: 80, p: 0.8, f: 0.2, c: 20.2, fiber: 2.8 },
    { id: 'lw_onigiri_salmon', name: 'ローソン 手巻おにぎり 紅鮭', aliases: ['ローソン', 'LAWSON', 'おにぎり', '紅鮭'], brand: 'ローソン', category: 'コンビニ', unit: '1個', kcal: 184, p: 5.7, f: 1.5, c: 37.2, fiber: 0.9 },

    // --- カップ麺・市販ドリンク・プロテイン・お菓子 ---
    { id: 'cupnoodle_reg', name: '日清 カップヌードル（レギュラー）', aliases: ['カップヌードル', 'カップ麺', 'カップラーメン', '日清'], brand: 'カップ麺・飲料', category: '市販品', unit: '1食', kcal: 351, p: 10.5, f: 14.6, c: 44.5, fiber: 2.0 },
    { id: 'cupnoodle_sea', name: '日清 カップヌードル シーフードヌードル', aliases: ['カップヌードル', 'シーフード', 'カップ麺', '日清'], brand: 'カップ麺・飲料', category: '市販品', unit: '1食', kcal: 340, p: 8.9, f: 13.6, c: 45.5, fiber: 1.8 },
    { id: 'cupnoodle_pro', name: '日清 カップヌードル PRO 高たんぱく＆低糖質', aliases: ['カップヌードルプロ', 'カップヌードルPRO', '低糖質カップ麺', '日清'], brand: 'カップ麺・飲料', category: '市販品', unit: '1食', kcal: 274, p: 15.2, f: 16.8, c: 35.4, fiber: 20.1 },
    { id: 'donbei_kitsune', name: '日清のどん兵衛 きつねうどん', aliases: ['どん兵衛', 'カップうどん', '日清'], brand: 'カップ麺・飲料', category: '市販品', unit: '1食', kcal: 421, p: 9.8, f: 17.5, c: 56.1, fiber: 2.5 },
    { id: 'savas_200', name: '明治 ザバス(SAVAS) ミルクプロテイン 脂肪0（200ml）', aliases: ['ザバス', 'SAVAS', 'ミルクプロテイン', 'プロテイン', '明治'], brand: 'カップ麺・飲料', category: '市販品', unit: '1本', kcal: 102, p: 15.0, f: 0.0, c: 10.4, fiber: 0.0 },
    { id: 'savas_430', name: '明治 ザバス(SAVAS) ミルクプロテイン（430ml・P20g）', aliases: ['ザバス', 'SAVAS', 'ミルクプロテイン', 'プロテイン'], brand: 'カップ麺・飲料', category: '市販品', unit: '1本', kcal: 145, p: 20.0, f: 0.0, c: 16.0, fiber: 0.0 },
    { id: 'oikos_plain', name: 'ダノン オイコス（プレーン砂糖不使用）', aliases: ['オイコス', 'OIKOS', 'ダノン', 'ギリシャヨーグルト'], brand: 'カップ麺・飲料', category: '市販品', unit: '1個', kcal: 71, p: 12.0, f: 0.0, c: 5.2, fiber: 0.0 },
    { id: 'ippon_protein', name: 'アサヒ 1本満足バー プロテインチョコ', aliases: ['一本満足バー', '1本満足バー', 'プロテインバー'], brand: 'カップ麺・飲料', category: '市販品', unit: '1本', kcal: 183, p: 15.0, f: 8.5, c: 12.1, fiber: 1.5 },
    { id: 'in_jelly_energy', name: '森永 inゼリー エネルギー（マスカット味）', aliases: ['インゼリー', 'ウイダーインゼリー', 'ゼリー飲料'], brand: 'カップ麺・飲料', category: '市販品', unit: '1袋', kcal: 180, p: 0.0, f: 0.0, c: 45.0, fiber: 0.0 },
    { id: 'jagariko_salad', name: 'カルビー じゃがりこ サラダ（1カップ）', aliases: ['じゃがりこ', 'カルビー', 'お菓子', 'スナック'], brand: 'カップ麺・飲料', category: '市販品', unit: '1個', kcal: 284, p: 4.1, f: 13.7, c: 36.0, fiber: 2.5 },

    // --- 外食・カフェチェーン定番 ---
    { id: 'mcd_bigmac', name: 'マクドナルド ビッグマック', aliases: ['マック', 'マクドナルド', 'ビッグマック', 'ハンバーガー'], brand: '外食チェーン', category: '外食', unit: '1個', kcal: 525, p: 26.0, f: 28.3, c: 41.8, fiber: 2.6 },
    { id: 'mcd_teriyaki', name: 'マクドナルド てりやきマックバーガー', aliases: ['マック', 'マクドナルド', 'てりやきマックバーガー'], brand: '外食チェーン', category: '外食', unit: '1個', kcal: 478, p: 14.9, f: 29.8, c: 37.8, fiber: 1.7 },
    { id: 'mcd_potato_m', name: 'マクドナルド マックフライポテト（Mサイズ）', aliases: ['マック', 'マクドナルド', 'ポテト', 'フライドポテト'], brand: '外食チェーン', category: '外食', unit: '1個', kcal: 410, p: 5.5, f: 20.1, c: 51.7, fiber: 4.2 },
    { id: 'mcd_nugget_5', name: 'マクドナルド チキンマックナゲット（5ピース）', aliases: ['マック', 'マクドナルド', 'ナゲット', 'チキンナゲット'], brand: '外食チェーン', category: '外食', unit: '5個', kcal: 270, p: 15.1, f: 17.5, c: 13.1, fiber: 0.7 },
    { id: 'sbux_latte', name: 'スターバックス スターバックスラテ（Tall・ミルク）', aliases: ['スタバ', 'スターバックス', 'カフェラテ', 'ラテ'], brand: '外食チェーン', category: '外食', unit: '1杯', kcal: 219, p: 10.6, f: 12.1, c: 16.9, fiber: 0.0 },
    { id: 'sbux_saladwrap', name: 'スターバックス 根菜チキン サラダラップ', aliases: ['スタバ', 'スターバックス', 'サラダラップ', 'ラップサンド'], brand: '外食チェーン', category: '外食', unit: '1個', kcal: 204, p: 10.2, f: 8.6, c: 22.8, fiber: 3.8 },
    { id: 'saize_doria', name: 'サイゼリヤ ミラノ風ドリア', aliases: ['サイゼ', 'サイゼリヤ', 'ミラノ風ドリア', 'ドリア'], brand: '外食チェーン', category: '外食', unit: '1皿', kcal: 521, p: 17.2, f: 20.5, c: 67.0, fiber: 2.1 },
    { id: 'saize_shrimp_salad', name: 'サイゼリヤ 小エビのサラダ', aliases: ['サイゼ', 'サイゼリヤ', '小エビのサラダ', 'サラダ'], brand: '外食チェーン', category: '外食', unit: '1皿', kcal: 192, p: 8.8, f: 13.2, c: 9.8, fiber: 2.4 },
    { id: 'ootoya_hokke', name: '大戸屋 しまほっけの炭火焼き定食', aliases: ['大戸屋', 'ほっけ定食', '焼き魚定食'], brand: '外食チェーン', category: '外食', unit: '1食', kcal: 618, p: 39.2, f: 17.5, c: 76.0, fiber: 4.5 },
    { id: 'ootoya_kurozu', name: '大戸屋 鶏と野菜の黒酢あん定食', aliases: ['大戸屋', '黒酢あん定食', '黒酢'], brand: '外食チェーン', category: '外食', unit: '1食', kcal: 938, p: 32.5, f: 31.2, c: 130.5, fiber: 6.2 },

    // --- 冷凍食品（スーパー・コンビニ定番） ---
    { id: 'fz_nichirei_chahan_half', name: 'ニチレイ 本格炒め炒飯（1/2袋 225g）', aliases: ['冷凍食品', '冷食', '冷凍チャーハン', '本格炒め炒飯', 'ニチレイ', 'チャーハン'], brand: '冷凍食品', category: '冷凍食品', unit: '1/2袋(225g)', kcal: 475, p: 11.7, f: 16.4, c: 69.8, fiber: 1.8 },
    { id: 'fz_nichirei_chahan_full', name: 'ニチレイ 本格炒め炒飯（1袋 450g）', aliases: ['冷凍食品', '冷食', '冷凍チャーハン', '本格炒め炒飯', 'ニチレイ'], brand: '冷凍食品', category: '冷凍食品', unit: '1袋(450g)', kcal: 950, p: 23.4, f: 32.9, c: 139.5, fiber: 3.6 },
    { id: 'fz_ajinomoto_the_chahan', name: '味の素 ザ★チャーハン（1/2袋 300g）', aliases: ['冷凍食品', '冷食', 'ザチャーハン', 'ザ★チャーハン', '味の素', '冷凍チャーハン'], brand: '冷凍食品', category: '冷凍食品', unit: '1/2袋(300g)', kcal: 536, p: 12.0, f: 16.0, c: 86.0, fiber: 2.1 },
    { id: 'fz_maruha_chahan', name: 'マルハニチロ あおり炒めの焼豚炒飯（1/2袋 225g）', aliases: ['冷凍食品', '冷食', '焼豚炒飯', 'あおり炒め', 'マルハニチロ', '冷凍チャーハン'], brand: '冷凍食品', category: '冷凍食品', unit: '1/2袋(225g)', kcal: 468, p: 12.6, f: 15.8, c: 68.5, fiber: 1.6 },
    { id: 'fz_nichirei_pilaf', name: 'ニチレイ えびピラフ（1/2袋 225g）', aliases: ['冷凍食品', '冷食', 'えびピラフ', 'エビピラフ', 'ニチレイ'], brand: '冷凍食品', category: '冷凍食品', unit: '1/2袋(225g)', kcal: 392, p: 9.0, f: 8.6, c: 69.5, fiber: 1.8 },
    { id: 'fz_yaki_onigiri', name: 'ニッスイ 大きな大きな焼きおにぎり（1個 80g）', aliases: ['冷凍食品', '冷食', '焼きおにぎり', 'ニッスイ', '冷凍おにぎり'], brand: '冷凍食品', category: '冷凍食品', unit: '1個(80g)', kcal: 154, p: 3.0, f: 1.0, c: 33.4, fiber: 0.6 },
    { id: 'fz_ajinomoto_gyoza_6', name: '味の素 冷凍ギョーザ（6個・1/2袋）', aliases: ['冷凍食品', '冷食', '冷凍餃子', '味の素餃子', 'ギョーザ', '味の素'], brand: '冷凍食品', category: '冷凍食品', unit: '6個', kcal: 210, p: 9.0, f: 8.4, c: 24.0, fiber: 1.5 },
    { id: 'fz_ajinomoto_gyoza_12', name: '味の素 冷凍ギョーザ（12個・1袋まるごと）', aliases: ['冷凍食品', '冷食', '冷凍餃子', '味の素餃子', 'ギョーザ', '味の素'], brand: '冷凍食品', category: '冷凍食品', unit: '12個(1袋)', kcal: 420, p: 18.0, f: 16.8, c: 48.0, fiber: 3.0 },
    { id: 'fz_ajinomoto_shumai', name: '味の素 ザ★シュウマイ（3個）', aliases: ['冷凍食品', '冷食', 'ザシュウマイ', '焼売', 'しゅうまい', '味の素'], brand: '冷凍食品', category: '冷凍食品', unit: '3個', kcal: 234, p: 10.5, f: 15.0, c: 14.1, fiber: 0.9 },
    { id: 'fz_nichirei_tokukara', name: 'ニチレイ 特から（冷凍唐揚げ・3個）', aliases: ['冷凍食品', '冷食', '特から', '冷凍唐揚げ', 'からあげ', 'ニチレイ'], brand: '冷凍食品', category: '冷凍食品', unit: '3個(約115g)', kcal: 268, p: 16.8, f: 16.2, c: 13.8, fiber: 0.4 },
    { id: 'fz_nichirei_munekara', name: 'ニチレイ むねから（鶏むね唐揚げ・3個）', aliases: ['冷凍食品', '冷食', 'むねから', '冷凍唐揚げ', '鶏むね', 'ニチレイ'], brand: '冷凍食品', category: '冷凍食品', unit: '3個(約105g)', kcal: 192, p: 18.5, f: 8.4, c: 10.6, fiber: 0.4 },
    { id: 'fz_ajinomoto_karaage', name: '味の素 やわらか若鶏から揚げ（3個）', aliases: ['冷凍食品', '冷食', 'やわらか若鶏から揚げ', '冷凍唐揚げ', '味の素'], brand: '冷凍食品', category: '冷凍食品', unit: '3個(約90g)', kcal: 215, p: 12.8, f: 13.5, c: 10.5, fiber: 0.3 },
    { id: 'fz_mama_bolognese', name: 'マ・マー THE PASTA 濃厚ボロネーゼ（冷凍・1食）', aliases: ['冷凍食品', '冷食', '冷凍パスタ', 'ママー', 'ボロネーゼ', 'ミートソース', '日清製粉'], brand: '冷凍食品', category: '冷凍食品', unit: '1食(280g)', kcal: 468, p: 16.8, f: 16.2, c: 63.5, fiber: 4.0 },
    { id: 'fz_mama_carbonara', name: 'マ・マー THE PASTA カルボナーラ（冷凍・1食）', aliases: ['冷凍食品', '冷食', '冷凍パスタ', 'ママー', 'カルボナーラ'], brand: '冷凍食品', category: '冷凍食品', unit: '1食(280g)', kcal: 495, p: 16.2, f: 20.5, c: 61.2, fiber: 3.1 },
    { id: 'fz_mama_tarako', name: 'マ・マー 超もち生パスタ 濃厚たらこクリーム（1食）', aliases: ['冷凍食品', '冷食', '冷凍パスタ', '生パスタ', 'たらこパスタ', 'ママー'], brand: '冷凍食品', category: '冷凍食品', unit: '1食(275g)', kcal: 445, p: 14.5, f: 15.8, c: 61.0, fiber: 2.8 },
    { id: 'fz_ohmy_nasu', name: 'オーマイプレミアム 舞茸となすの香味醤油（冷凍パスタ）', aliases: ['冷凍食品', '冷食', '冷凍パスタ', 'オーマイ', '和風パスタ', 'ニップン'], brand: '冷凍食品', category: '冷凍食品', unit: '1食(260g)', kcal: 382, p: 11.4, f: 11.5, c: 58.2, fiber: 4.5 },
    { id: 'fz_katokichi_udon', name: 'テーブルマーク カトキチ 冷凍さぬきうどん（1玉 180g）', aliases: ['冷凍食品', '冷食', '冷凍うどん', 'カトキチ', 'さぬきうどん', 'テーブルマーク'], brand: '冷凍食品', category: '冷凍食品', unit: '1玉(180g)', kcal: 247, p: 5.6, f: 0.7, c: 54.5, fiber: 1.8 },
    { id: 'fz_nissin_tantan', name: '日清 冷凍 汁なし担々麺 大盛り（1食）', aliases: ['冷凍食品', '冷食', '汁なし担々麺', '冷凍ラーメン', '冷凍麺', '日清'], brand: '冷凍食品', category: '冷凍食品', unit: '1食(360g)', kcal: 685, p: 21.5, f: 27.5, c: 88.0, fiber: 5.4 },
    { id: 'fz_sev_nakamoto', name: 'セブンプレミアム 冷凍 蒙古タンメン中本 汁なし麻辛麺', aliases: ['冷凍食品', '冷食', 'セブン', 'セブンイレブン', '蒙古タンメン中本', '汁なし麻辛麺', '冷凍麺'], brand: '冷凍食品', category: '冷凍食品', unit: '1食(362g)', kcal: 618, p: 21.8, f: 21.5, c: 84.5, fiber: 6.2 },
    { id: 'fz_kinrei_nabeyaki', name: 'キンレイ お水がいらない 鍋焼うどん（冷凍・1食）', aliases: ['冷凍食品', '冷食', 'お水がいらない', '鍋焼うどん', 'キンレイ', '冷凍うどん'], brand: '冷凍食品', category: '冷凍食品', unit: '1食(550g)', kcal: 432, p: 17.8, f: 10.2, c: 67.5, fiber: 3.4 },
    { id: 'fz_gottsu_takoyaki', name: 'テーブルマーク ごっつ旨い大粒たこ焼（6個）', aliases: ['冷凍食品', '冷食', '冷凍たこ焼き', 'たこ焼き', 'ごっつ旨い', 'テーブルマーク'], brand: '冷凍食品', category: '冷凍食品', unit: '6個', kcal: 306, p: 8.6, f: 12.4, c: 39.8, fiber: 1.8 },
    { id: 'fz_gottsu_okonomi', name: 'テーブルマーク ごっつ旨いお好み焼（1枚）', aliases: ['冷凍食品', '冷食', '冷凍お好み焼き', 'お好み焼き', 'ごっつ旨い', 'テーブルマーク'], brand: '冷凍食品', category: '冷凍食品', unit: '1枚(300g)', kcal: 472, p: 16.5, f: 17.8, c: 61.5, fiber: 4.2 },
    { id: 'fz_meiji_gratin', name: '明治 えびグラタン（冷凍・1個 200g）', aliases: ['冷凍食品', '冷食', 'えびグラタン', '冷凍グラタン', '明治'], brand: '冷凍食品', category: '冷凍食品', unit: '1個(200g)', kcal: 245, p: 9.8, f: 9.4, c: 30.2, fiber: 1.5 },
    { id: 'fz_yoshokutei_hamburg', name: '味の素 洋食亭 ジューシーハンバーグ（冷凍・1個）', aliases: ['冷凍食品', '冷食', '冷凍ハンバーグ', '洋食亭', 'ハンバーグ', '味の素'], brand: '冷凍食品', category: '冷凍食品', unit: '1個(165g)', kcal: 298, p: 16.5, f: 18.2, c: 17.1, fiber: 1.2 },
    { id: 'fz_edamame', name: '冷凍 塩あじえだまめ（可食部 100g目安）', aliases: ['冷凍食品', '冷食', '冷凍枝豆', 'えだまめ', 'ニッスイ', 'マルハニチロ'], brand: '冷凍食品', category: '冷凍食品', unit: '約1小鉢(100g)', kcal: 134, p: 11.7, f: 6.2, c: 8.8, fiber: 5.0 },
    { id: 'fz_broccoli', name: '冷凍ブロッコリー（100g）', aliases: ['冷凍食品', '冷食', '冷凍ブロッコリー', '冷凍野菜'], brand: '冷凍食品', category: '冷凍食品', unit: '100g', kcal: 33, p: 3.9, f: 0.4, c: 5.2, fiber: 4.2 }
  ];

  /**
   * 次に食べるおすすめメニュー候補（残りカロリー＆不足栄養素に合わせて動的に選出）
   */
  const RECOMMENDATIONS = [
    // コンビニで買える
    {
      id: 'rec_conv_1',
      name: 'サラダチキン＋鮭おにぎり＋具だくさん味噌汁',
      tag: 'コンビニ',
      mealTypes: ['lunch', 'dinner'],
      kcal: 365, p: 33.7, f: 4.5, c: 44.9, fiber: 2.2,
      tip: '高たんぱく・低脂質の王道コンビニ組み合わせ。満足感がありながら約365kcalに抑えられます。',
      icon: '🍙'
    },
    {
      id: 'rec_conv_2',
      name: 'そば（ざる／かけ）＋ゆで卵＋ひじき煮',
      tag: 'コンビニ',
      mealTypes: ['lunch', 'dinner'],
      kcal: 444, p: 22.7, f: 8.5, c: 68.5, fiber: 7.0,
      tip: '食物繊維とたんぱく質をバランス良く確保。食後の血糖値も上がりにくい組み合わせです。',
      icon: '🍜'
    },
    {
      id: 'rec_conv_3',
      name: 'グリルチキンサラダ＋もち麦おにぎり＋豆乳',
      tag: 'コンビニ',
      mealTypes: ['breakfast', 'lunch', 'dinner'],
      kcal: 470, p: 32.0, f: 14.5, c: 53.0, fiber: 6.8,
      tip: '野菜・たんぱく質・良質な炭水化物が揃う黄金バランス。忙しい日のランチに最適です。',
      icon: '🥗'
    },
    {
      id: 'rec_conv_4',
      name: 'サバの塩焼きパック＋玄米おにぎり＋カップ豚汁',
      tag: 'コンビニ',
      mealTypes: ['lunch', 'dinner'],
      kcal: 580, p: 34.0, f: 26.2, c: 51.0, fiber: 5.5,
      tip: '良質なEPA/DHA（魚の脂）とたんぱく質がしっかり摂れる、コンビニ和定食スタイル。',
      icon: '🐟'
    },
    {
      id: 'rec_conv_5',
      name: 'オイコス（ギリシャヨーグルト）＋ゆで卵',
      tag: '軽食',
      mealTypes: ['breakfast', 'snack', 'dinner'],
      kcal: 168, p: 16.6, f: 5.2, c: 12.4, fiber: 0.0,
      tip: '残りカロリーが少ない時の救世主！約170kcalでたんぱく質16g以上をしっかり補給できます。',
      icon: '🥚'
    },
    {
      id: 'rec_conv_6',
      name: 'たんぱく質が摂れるチキン＆エッグロール＋野菜スープ',
      tag: 'コンビニ',
      mealTypes: ['breakfast', 'lunch'],
      kcal: 380, p: 26.0, f: 11.0, c: 43.0, fiber: 5.2,
      tip: '手軽に食べられてPFCバランス抜群。温かいスープで満腹感もアップします。',
      icon: '🥖'
    },
    {
      id: 'rec_conv_7',
      name: 'プロテインドリンク＋素焼きナッツ少量',
      tag: '軽食',
      mealTypes: ['snack', 'breakfast'],
      kcal: 195, p: 23.5, f: 8.0, c: 8.0, fiber: 1.5,
      tip: '脂質とたんぱく質を少し足したい間食にぴったり。腹持ちが良く次の食事までの空腹を防ぎます。',
      icon: '🥤'
    },
    {
      id: 'rec_conv_8',
      name: '冷奴（枝豆やキムチのせ）＋わかめスープ',
      tag: '軽食',
      mealTypes: ['dinner', 'snack'],
      kcal: 145, p: 11.5, f: 5.5, c: 11.0, fiber: 3.5,
      tip: '夜遅い時間やカロリー調整日の夜食に最適。消化に優しくたんぱく質と食物繊維を補えます。',
      icon: '🍲'
    },
    {
      id: 'rec_conv_9',
      name: 'カットりんご＋プロテインヨーグルト',
      tag: '軽食',
      mealTypes: ['breakfast', 'snack'],
      kcal: 164, p: 10.5, f: 0.2, c: 31.7, fiber: 2.2,
      tip: '甘いものが欲しい時のヘルシースイーツ代替。脂質ほぼゼロでさっぱり満たされます。',
      icon: '🍎'
    },

    // 自炊・簡単
    {
      id: 'rec_home_1',
      name: '納豆たまごかけ玄米ごはん＋具だくさん味噌汁',
      tag: '自炊',
      mealTypes: ['breakfast', 'lunch', 'dinner'],
      kcal: 460, p: 22.5, f: 13.1, c: 67.2, fiber: 6.9,
      tip: '5分で完成する日本の最強バランス飯。発酵食品と食物繊維で腸活にも◎。',
      icon: '🍚'
    },
    {
      id: 'rec_home_2',
      name: '鶏むね肉とブロッコリーのレンジ蒸し＋小盛りごはん',
      tag: '自炊',
      mealTypes: ['lunch', 'dinner'],
      kcal: 335, p: 32.0, f: 3.0, c: 44.0, fiber: 4.2,
      tip: '脂質を徹底的に抑えつつたんぱく質30g超え。ポン酢やごまダレで味変すると飽きません。',
      icon: '🥦'
    },
    {
      id: 'rec_home_3',
      name: 'オートミール鮭茶漬け（卵入り）',
      tag: '自炊',
      mealTypes: ['breakfast', 'lunch', 'dinner'],
      kcal: 310, p: 22.0, f: 8.5, c: 33.0, fiber: 4.0,
      tip: 'お湯とレンジで3分。低カロリーなのに食物繊維たっぷりで驚くほど腹持ちが良い一品です。',
      icon: '🥣'
    },
    {
      id: 'rec_home_4',
      name: '豆腐と豚しゃぶの温サラダ（ポン酢がけ）＋雑穀米',
      tag: '自炊',
      mealTypes: ['lunch', 'dinner'],
      kcal: 515, p: 31.0, f: 14.5, c: 62.0, fiber: 5.5,
      tip: '茹でることで余分な脂をカット。ビタミンB1とたんぱく質が豊富で疲労回復にもおすすめ。',
      icon: '🥢'
    },
    {
      id: 'rec_home_5',
      name: '鮭のホイル焼き（きのこたっぷり）＋ごはん＋味噌汁',
      tag: '自炊',
      mealTypes: ['dinner', 'lunch'],
      kcal: 495, p: 30.5, f: 8.0, c: 71.0, fiber: 5.8,
      tip: '油を使わずジューシーに仕上がる定番ヘルシー夕食。きのこの食物繊維で満足感アップ。',
      icon: '🍄'
    },
    {
      id: 'rec_home_6',
      name: '具だくさん野菜と鶏団子の和風鍋（1人前）',
      tag: '自炊',
      mealTypes: ['dinner'],
      kcal: 295, p: 25.0, f: 9.0, c: 26.0, fiber: 6.5,
      tip: '白菜・豆腐・きのこをたっぷり入れて体積アップ。カロリーを抑えたい夜のメインに完璧です。',
      icon: '🥘'
    },
    {
      id: 'rec_home_7',
      name: '全粒粉トースト＋目玉焼き＋ツナサラダ＋ヨーグルト',
      tag: '自炊',
      mealTypes: ['breakfast'],
      kcal: 420, p: 25.0, f: 14.0, c: 46.5, fiber: 4.5,
      tip: '朝の代謝スイッチを入れる洋食プレート。たんぱく質をしっかり摂ることで1日の食欲が安定します。',
      icon: '🍳'
    },
    {
      id: 'rec_home_8',
      name: '鶏ささみとアボカドのわさび醤油丼',
      tag: '自炊',
      mealTypes: ['lunch', 'dinner'],
      kcal: 560, p: 34.0, f: 16.5, c: 68.0, fiber: 5.2,
      tip: 'アボカドの良質な脂質と食物繊維をプラス。カフェ風で美味しく栄養バランスが整います。',
      icon: '🥑'
    },

    // 外食・定食
    {
      id: 'rec_out_1',
      name: '焼き魚定食（ほっけ・サバ・鮭）ごはん普通盛り',
      tag: '外食',
      mealTypes: ['lunch', 'dinner'],
      kcal: 615, p: 32.5, f: 18.0, c: 78.0, fiber: 4.5,
      tip: '外食で迷ったら焼き魚定食！大戸屋や定食屋で最もPFCバランスが整いやすいメニューです。',
      icon: '🍱'
    },
    {
      id: 'rec_out_2',
      name: '海鮮丼・マグロ鉄火丼（味噌汁付き）',
      tag: '外食',
      mealTypes: ['lunch', 'dinner'],
      kcal: 590, p: 35.0, f: 10.5, c: 84.0, fiber: 2.8,
      tip: '高たんぱく＆低脂質な外食の代表格。しっかり炭水化物も摂れるので活動量が多い日に◎。',
      icon: '🍣'
    },
    {
      id: 'rec_out_3',
      name: '親子丼（ごはん少なめ）＋小鉢・味噌汁',
      tag: '外食',
      mealTypes: ['lunch', 'dinner'],
      kcal: 540, p: 29.0, f: 14.0, c: 72.0, fiber: 3.0,
      tip: '鶏肉と卵で良質なたんぱく質をしっかり確保。揚げ物系の丼より脂質を大幅に抑えられます。',
      icon: '🍛'
    },
    {
      id: 'rec_out_4',
      name: '焼肉・ステーキランチ（赤身肉150g＋サラダ＋ライス）',
      tag: '外食',
      mealTypes: ['lunch', 'dinner'],
      kcal: 680, p: 38.0, f: 22.0, c: 78.0, fiber: 3.5,
      tip: '残りカロリーに余裕がある日のご褒美メニュー！赤身肉なら鉄分・たんぱく質も豊富です。',
      icon: '🥩'
    },
    {
      id: 'rec_out_5',
      name: 'サブウェイ風ターキー・チキンの野菜多めサンド＋スープ',
      tag: '外食',
      mealTypes: ['lunch', 'breakfast'],
      kcal: 410, p: 24.0, f: 8.5, c: 58.0, fiber: 6.2,
      tip: '野菜たっぷりで低脂質。ドレッシングをオイル＆ビネガーや塩こしょうにするとさらにヘルシー。',
      icon: '🥪'
    },
    {
      id: 'rec_out_6',
      name: '刺身定食（ごはん少なめ・豆腐・味噌汁付き）',
      tag: '外食',
      mealTypes: ['lunch', 'dinner'],
      kcal: 475, p: 34.0, f: 9.0, c: 61.0, fiber: 2.5,
      tip: '外食でも500kcal以下に収まり、たんぱく質30g以上が摂れる超優等生メニューです。',
      icon: '🐟'
    },
    {
      id: 'rec_out_7',
      name: '鶏白湯・塩タンメン（野菜たっぷり・スープ控えめ）',
      tag: '外食',
      mealTypes: ['lunch', 'dinner'],
      kcal: 560, p: 22.0, f: 14.0, c: 82.0, fiber: 6.5,
      tip: '麺類が食べたい時は野菜たっぷりのタンメンをチョイス。スープを残せば塩分と脂質もカット。',
      icon: '🍜'
    },

    // 超軽食・調整用（残りカロリーが少ない時）
    {
      id: 'rec_light_1',
      name: 'わかめと豆腐の具だくさん味噌汁＋枝豆',
      tag: '軽食',
      mealTypes: ['dinner', 'snack'],
      kcal: 135, p: 11.0, f: 5.5, c: 11.5, fiber: 4.5,
      tip: '温かい汁物と噛みごたえのある枝豆で、135kcalでもしっかり満足感を得られます。',
      icon: '🫛'
    },
    {
      id: 'rec_light_2',
      name: 'サラダチキンバー（1本）＋野菜スティック',
      tag: '軽食',
      mealTypes: ['snack', 'dinner'],
      kcal: 115, p: 15.0, f: 1.8, c: 9.5, fiber: 2.8,
      tip: 'あと少しだけ何か食べたい時に。片手で食べられて高たんぱく・超低脂質です。',
      icon: '🥕'
    },
    {
      id: 'rec_light_3',
      name: '温かいハーブティー / 無糖炭酸水＋キウイ1個',
      tag: '軽食',
      mealTypes: ['snack', 'dinner'],
      kcal: 55, p: 1.0, f: 0.2, c: 13.5, fiber: 2.5,
      tip: '今日の目標カロリーまであとわずか！ビタミンCと食物繊維を摂りつつ軽やかに締めましょう。',
      icon: '🥝'
    }
  ];

  // デモ写真解析用サンプルプリセット
  const DEMO_PHOTO_SAMPLES = [
    {
      label: '焼き鮭定食',
      emoji: '🍱',
      bg: 'linear-gradient(135deg, #fef3c7, #fde68a)',
      result: {
        name: '焼き鮭の和定食（玄米・味噌汁・ほうれん草おひたし）',
        mealType: 'lunch',
        kcal: 565, p: 32.4, f: 11.2, c: 79.5, fiber: 5.8,
        items: [
          { name: '焼き鮭（1切れ）', kcal: 135, p: 22.0, f: 4.8, c: 0.2, fiber: 0.0 },
          { name: '玄米ごはん（150g）', kcal: 228, p: 4.2, f: 1.5, c: 53.4, fiber: 2.1 },
          { name: 'わかめと豆腐の味噌汁', kcal: 54, p: 3.6, f: 1.6, c: 6.2, fiber: 1.4 },
          { name: 'ほうれん草のおひたし＆小鉢', kcal: 148, p: 2.6, f: 3.3, c: 19.7, fiber: 2.3 }
        ],
        comment: '高たんぱく＆良質な魚の脂が摂れる理想的な和食バランスです！'
      }
    },
    {
      label: 'チキンサラダボウル',
      emoji: '🥗',
      bg: 'linear-gradient(135deg, #d1fae5, #a7f3d0)',
      result: {
        name: 'グリルチキンとアボカドのパワーサラダボウル',
        mealType: 'lunch',
        kcal: 410, p: 31.5, f: 18.0, c: 28.5, fiber: 7.4,
        items: [
          { name: 'グリルチキン（120g）', kcal: 165, p: 26.0, f: 5.5, c: 1.0, fiber: 0.0 },
          { name: 'アボカド（1/2個）', kcal: 125, p: 1.8, f: 11.5, c: 4.5, fiber: 3.8 },
          { name: '雑穀・葉野菜・トマト', kcal: 120, p: 3.7, f: 1.0, c: 23.0, fiber: 3.6 }
        ],
        comment: '食物繊維とたんぱく質がとても豊富！午後も眠くなりにくいヘルシーな一皿です。'
      }
    },
    {
      label: '特製ラーメン',
      emoji: '🍜',
      bg: 'linear-gradient(135deg, #ffedd5, #fed7aa)',
      result: {
        name: '味玉チャーシュー醤油ラーメン',
        mealType: 'dinner',
        kcal: 685, p: 28.5, f: 22.0, c: 88.0, fiber: 3.4,
        items: [
          { name: '醤油ラーメン（麺・スープ）', kcal: 510, p: 17.5, f: 13.0, c: 85.0, fiber: 3.2 },
          { name: 'チャーシュー＆味玉', kcal: 175, p: 11.0, f: 9.0, c: 3.0, fiber: 0.2 }
        ],
        comment: '炭水化物と脂質がやや多め。次の食事は野菜・海藻とたんぱく質中心にするとバランスが整います。'
      }
    },
    {
      label: 'カフェ朝食プレート',
      emoji: '🍳',
      bg: 'linear-gradient(135deg, #e0f2fe, #bae6fd)',
      result: {
        name: 'バタートースト＆目玉焼き・サラダ・カフェラテ',
        mealType: 'breakfast',
        kcal: 485, p: 19.5, f: 24.5, c: 44.5, fiber: 3.8,
        items: [
          { name: 'バタートースト（6枚切り）', kcal: 230, p: 5.7, f: 10.7, c: 28.1, fiber: 1.4 },
          { name: '目玉焼き＆グリーンサラダ', kcal: 135, p: 7.6, f: 7.3, c: 7.2, fiber: 2.4 },
          { name: 'カフェラテ（無糖）', kcal: 120, p: 6.2, f: 6.5, c: 9.2, fiber: 0.0 }
        ],
        comment: '心地よい朝の定番セット！昼食でたんぱく質をしっかり補うと1日のバランスがさらに良くなります。'
      }
    }
  ];

  NS.FOOD_DB = FOOD_DB;
  NS.RECOMMENDATIONS = RECOMMENDATIONS;
  NS.DEMO_PHOTO_SAMPLES = DEMO_PHOTO_SAMPLES;
})(window.NutriSnap);
