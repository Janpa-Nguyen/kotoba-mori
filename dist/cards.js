const starterDecks = [
  {
    id: "kana", name: "Hiragana", icon: "あ",
    description: "46 chữ cái cơ bản",
    entries: [
      ["あ","a"],["い","i"],["う","u"],["え","e"],["お","o"],
      ["か","ka"],["き","ki"],["く","ku"],["け","ke"],["こ","ko"],
      ["さ","sa"],["し","shi"],["す","su"],["せ","se"],["そ","so"],
      ["た","ta"],["ち","chi"],["つ","tsu"],["て","te"],["と","to"],
      ["な","na"],["に","ni"],["ぬ","nu"],["ね","ne"],["の","no"],
      ["は","ha"],["ひ","hi"],["ふ","fu"],["へ","he"],["ほ","ho"],
      ["ま","ma"],["み","mi"],["む","mu"],["め","me"],["も","mo"],
      ["や","ya"],["ゆ","yu"],["よ","yo"],
      ["ら","ra"],["り","ri"],["る","ru"],["れ","re"],["ろ","ro"],
      ["わ","wa"],["を","o (viết wo khi gõ)"],["ん","n"]
    ].map(([jp, vi]) => [jp, "", vi])
  },
  {
    id: "katakana", name: "Katakana", icon: "ア",
    description: "46 chữ cái cơ bản",
    entries: [
      ["ア","a"],["イ","i"],["ウ","u"],["エ","e"],["オ","o"],
      ["カ","ka"],["キ","ki"],["ク","ku"],["ケ","ke"],["コ","ko"],
      ["サ","sa"],["シ","shi"],["ス","su"],["セ","se"],["ソ","so"],
      ["タ","ta"],["チ","chi"],["ツ","tsu"],["テ","te"],["ト","to"],
      ["ナ","na"],["ニ","ni"],["ヌ","nu"],["ネ","ne"],["ノ","no"],
      ["ハ","ha"],["ヒ","hi"],["フ","fu"],["ヘ","he"],["ホ","ho"],
      ["マ","ma"],["ミ","mi"],["ム","mu"],["メ","me"],["モ","mo"],
      ["ヤ","ya"],["ユ","yu"],["ヨ","yo"],
      ["ラ","ra"],["リ","ri"],["ル","ru"],["レ","re"],["ロ","ro"],
      ["ワ","wa"],["ヲ","o (viết wo khi gõ)"],["ン","n"]
    ].map(([jp, vi]) => [jp, "", vi])
  },
  {
    id: "n5", name: "Từ vựng N5", icon: "言",
    description: "Từ thông dụng và câu ví dụ",
    entries: [
      ["水","みず","nước","水を飲みます。— Tôi uống nước."],
      ["本","ほん","sách","本を読みます。— Tôi đọc sách."],
      ["学校","がっこう","trường học","学校へ行きます。— Tôi đến trường."],
      ["学生","がくせい","học sinh, sinh viên","私は学生です。— Tôi là sinh viên."],
      ["先生","せんせい","giáo viên, thầy/cô","田中さんは先生です。— Anh/chị Tanaka là giáo viên."],
      ["友達","ともだち","bạn bè","友達と話します。— Tôi nói chuyện với bạn."],
      ["猫","ねこ","mèo","猫がいます。— Có một con mèo."],
      ["犬","いぬ","chó","犬が好きです。— Tôi thích chó."],
      ["家","いえ","nhà","家に帰ります。— Tôi về nhà."],
      ["駅","えき","ga tàu","駅はどこですか。— Ga tàu ở đâu?"],
      ["電車","でんしゃ","tàu điện","電車に乗ります。— Tôi lên tàu điện."],
      ["今日","きょう","hôm nay","今日は月曜日です。— Hôm nay là thứ Hai."],
      ["明日","あした","ngày mai","明日、会いましょう。— Ngày mai gặp nhé."],
      ["昨日","きのう","hôm qua","昨日は休みでした。— Hôm qua là ngày nghỉ."],
      ["朝","あさ","buổi sáng","朝、パンを食べます。— Buổi sáng tôi ăn bánh mì."],
      ["夜","よる","buổi tối, đêm","夜、本を読みます。— Buổi tối tôi đọc sách."],
      ["食べる","たべる","ăn","りんごを食べます。— Tôi ăn táo."],
      ["飲む","のむ","uống","お茶を飲みます。— Tôi uống trà."],
      ["行く","いく","đi","日本へ行きます。— Tôi đi Nhật."],
      ["来る","くる","đến","友達が来ます。— Bạn tôi sẽ đến."],
      ["見る","みる","nhìn, xem","映画を見ます。— Tôi xem phim."],
      ["聞く","きく","nghe, hỏi","音楽を聞きます。— Tôi nghe nhạc."],
      ["読む","よむ","đọc","新聞を読みます。— Tôi đọc báo."],
      ["書く","かく","viết","名前を書きます。— Tôi viết tên."],
      ["大きい","おおきい","to, lớn","大きい犬がいます。— Có một con chó to."],
      ["小さい","ちいさい","nhỏ","小さい店です。— Đó là một cửa hàng nhỏ."],
      ["新しい","あたらしい","mới","新しい本を買います。— Tôi mua một cuốn sách mới."],
      ["楽しい","たのしい","vui","日本語の勉強は楽しいです。— Học tiếng Nhật rất vui."],
      ["おはようございます","","chào buổi sáng (lịch sự)","先生、おはようございます。— Em chào thầy/cô buổi sáng ạ."],
      ["ありがとうございます","","xin cảm ơn (lịch sự)","手伝ってくれて、ありがとうございます。— Cảm ơn bạn đã giúp tôi."]
    ]
  }
];

const grammarDeck = {
  id: "grammar-basic", name: "Ngữ pháp cơ bản", icon: "文",
  description: "Điền chỗ trống và ôn mẫu câu"
};

// Each entry contains a question, a Vietnamese cue, the pattern, its use, and an example.
const grammarEntries = [
  ["私は学生（　）。", "Tôi là sinh viên. Điền đuôi khẳng định lịch sự.", "N₁ は N₂ です", "Điền です. Mẫu này giới thiệu hoặc xác định N₁ là N₂. Trợ từ は đọc là わ.", "妹は高校生です。— Em gái tôi là học sinh cấp ba."],
  ["私は先生（　）。", "Tôi không phải là giáo viên. Dùng dạng phủ định lịch sự có じゃ.", "N じゃありません", "Điền じゃありません. Dùng để phủ định danh từ. Dạng đầy đủ là ではありません.", "ここは駅じゃありません。— Đây không phải là nhà ga."],
  ["山田さんは学生です（　）。", "Anh/chị Yamada có phải là sinh viên không? Thêm trợ từ hỏi.", "～ですか", "Điền か. Đặt か sau です hoặc ます để tạo câu hỏi lịch sự.", "お仕事は何ですか。— Công việc của bạn là gì?"],
  ["私（　）学生です。", "Tôi cũng là sinh viên. Điền trợ từ mang nghĩa “cũng”.", "N も", "Điền も. Trợ từ も thường đứng thay は khi thêm một đối tượng cùng đặc điểm.", "兄も会社員です。— Anh trai tôi cũng là nhân viên công ty."],
  ["これは私（　）本です。", "Đây là sách của tôi. Điền trợ từ nối hai danh từ.", "N₁ の N₂", "Điền の. N₁ bổ nghĩa cho N₂, chẳng hạn chỉ sở hữu, nguồn gốc hoặc loại.", "日本語の本を読みます。— Tôi đọc sách tiếng Nhật."],
  ["この本は（　）ですか。", "Cuốn sách này bao nhiêu tiền? Điền từ hỏi giá.", "N は いくらですか", "Điền いくら. Dùng để hỏi giá của một món đồ.", "そのかばんはいくらですか。— Cái túi đó bao nhiêu tiền?"],
  ["毎朝、水（　）飲みます。", "Mỗi sáng tôi uống nước. Đánh dấu thứ được uống.", "N を V", "Điền を. Trợ từ を đánh dấu tân ngữ trực tiếp. を đọc là お.", "夜、本を読みます。— Buổi tối tôi đọc sách."],
  ["七時（　）起きます。", "Tôi thức dậy lúc 7 giờ. Đánh dấu mốc giờ cụ thể.", "Thời điểm に V", "Điền に. Dùng に sau mốc cụ thể như giờ hoặc ngày. Với 毎日 hay 今日, thường bỏ に.", "日曜日に友達と会います。— Tôi gặp bạn vào Chủ nhật."],
  ["駅（　）行きます。", "Tôi đi về phía nhà ga. Điền trợ từ chỉ hướng đọc là え.", "Địa điểm へ 行きます", "Điền へ. Dùng sau địa điểm để chỉ hướng di chuyển. Ở đây cũng có thể dùng に để chỉ đích đến.", "来月、日本へ行きます。— Tháng sau tôi đi Nhật."],
  ["図書館（　）勉強します。", "Tôi học ở thư viện. Đánh dấu nơi hành động diễn ra.", "Địa điểm で V", "Điền で. Dùng で để chỉ nơi thực hiện một hành động.", "家で映画を見ます。— Tôi xem phim ở nhà."],
  ["電車（　）学校へ行きます。", "Tôi đi đến trường bằng tàu điện. Đánh dấu phương tiện.", "Phương tiện で V", "Điền で. Trợ từ で còn dùng để chỉ phương tiện hoặc công cụ.", "はしでご飯を食べます。— Tôi ăn cơm bằng đũa."],
  ["友達（　）映画を見ます。", "Tôi xem phim cùng bạn. Điền trợ từ chỉ người cùng làm.", "Người と V", "Điền と. Trợ từ と chỉ người cùng thực hiện hành động.", "母と買い物に行きます。— Tôi đi mua sắm với mẹ."],
  ["机の上に本（　）あります。", "Trên bàn có sách. Đánh dấu vật đang hiện diện.", "Địa điểm に Vật が あります", "Điền が. Dùng あります để nói một vật có ở đâu.", "部屋にいすがあります。— Trong phòng có ghế."],
  ["庭に猫が（　）。", "Ngoài vườn có một con mèo. Dùng động từ tồn tại dành cho người hoặc động vật.", "Địa điểm に Người/động vật が います", "Điền います. Dùng います cho người và động vật.", "教室に学生がいます。— Trong lớp có học sinh."],
  ["毎朝、パンを食べ（　）。", "Mỗi sáng tôi ăn bánh mì. Dùng đuôi khẳng định lịch sự của động từ.", "V-ます", "Điền ます. Dạng lịch sự khẳng định dùng cho thói quen hoặc việc sẽ làm.", "明日、早く起きます。— Ngày mai tôi sẽ dậy sớm."],
  ["コーヒーは飲み（　）。", "Tôi không uống cà phê. Dùng đuôi phủ định lịch sự.", "V-ません", "Điền ません. Dạng phủ định lịch sự cho hiện tại hoặc tương lai.", "明日は働きません。— Ngày mai tôi không làm việc."],
  ["昨日、本を読み（　）。", "Hôm qua tôi đã đọc sách. Dùng đuôi quá khứ khẳng định lịch sự.", "V-ました", "Điền ました. Dùng cho hành động đã xảy ra.", "昨日、映画を見ました。— Hôm qua tôi đã xem phim."],
  ["昨日、テレビを見（　）。", "Hôm qua tôi không xem TV. Dùng đuôi quá khứ phủ định lịch sự.", "V-ませんでした", "Điền ませんでした. Dùng để nói một việc đã không xảy ra trong quá khứ.", "昨日はコーヒーを飲みませんでした。— Hôm qua tôi không uống cà phê."],
  ["日本へ行き（　）。", "Tôi muốn đi Nhật. Dùng mẫu nói mong muốn của bản thân.", "Gốc V-ます + たいです", "Điền たいです. Bỏ ます rồi thêm たいです, chẳng hạn 行きます → 行きたいです.", "すしを食べたいです。— Tôi muốn ăn sushi."],
  ["ここに名前を書いて（　）。", "Hãy viết tên vào đây. Hoàn thành lời yêu cầu lịch sự.", "V-て ください", "Điền ください. Dùng sau thể て để yêu cầu hoặc hướng dẫn lịch sự.", "ここで待ってください。— Vui lòng đợi ở đây."]
];

function withGrammarDeck(data) {
  if (data.decks.some(deck => deck.id === grammarDeck.id)) return data;
  const usedIds = new Set(data.cards.map(card => card.id));
  const grammarCards = grammarEntries.map(([jp, prompt, reading, vi, example], index) => {
    let id = grammarDeck.id + "-" + (index + 1);
    while (usedIds.has(id)) id += "-starter";
    usedIds.add(id);
    return {id, deck: grammarDeck.id, jp, prompt, reading, vi, example, due: 0, interval: 0, reviews: 0};
  });
  return {...data, decks: [...data.decks, grammarDeck], cards: [...data.cards, ...grammarCards]};
}

function initialData() {
  return withGrammarDeck({
    version: 1,
    decks: starterDecks.map(({entries, ...deck}) => deck),
    cards: starterDecks.flatMap(({id, entries}) =>
      entries.map(([jp, reading, vi, example = ""], index) => ({
        id: id + "-" + index, deck: id, jp, reading, vi, example,
        due: 0, interval: 0, reviews: 0
      }))
    ),
    history: {}
  });
}
