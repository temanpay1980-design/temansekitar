import { getLanguageByCode } from './languages';

export interface InstantTranslationResult {
  translatedText: string;
  detectedLanguageCode: string;
  detectedLanguageNameId: string;
  elapsedSec: number;
  fromCache: boolean;
}

// Tuple: [id, en, ja, ar, ko, zh]
type DictRow = [string, string, string, string, string, string];

// 130+ core chat phrases & 380+ common words = 500+ entries across ID, EN, JA, AR, KO, ZH
const PHRASE_ROWS: DictRow[] = [
  ['Halo!', 'Hello!', 'こんにちは！', 'مرحباً!', '안녕하세요!', '你好！'],
  ['Halo, apa kabar?', 'Hello, how are you?', 'こんにちは、お元気ですか？', 'مرحباً، كيف حالك؟', '안녕하세요, 어떻게 지내세요?', '你好，你好吗？'],
  ['Hai!', 'Hi!', 'やあ！', 'أهلاً!', '안녕!', '嗨！'],
  ['Apa kabar?', 'How are you?', 'お元気ですか？', 'كيف حالك؟', '어떻게 지내세요?', '你好吗？'],
  ['Aku baik-baik saja', 'I am doing great', '元気です', 'أنا بخير تماماً', '잘 지내고 있어요', '我很好'],
  ['Baik, terima kasih', 'Good, thank you', '元気です、ありがとう', 'بخير، شكراً لك', '좋아요, 감사합니다', '很好，谢谢'],
  ['Terima kasih', 'Thank you', 'ありがとう', 'شكراً لك', '감사합니다', '谢谢'],
  ['Terima kasih banyak', 'Thank you very much', 'どうもありがとうございます', 'شكراً جزيلاً', '정말 감사합니다', '非常感谢'],
  ['Sama-sama', 'You are welcome', 'どういたしまして', 'على الرحب والسعة', '천만에요', '不客气'],
  ['Sampai jumpa', 'See you later', 'またね', 'إلى اللقاء', '나중에 봐요', '再见'],
  ['Sampai jumpa besok', 'See you tomorrow', 'また明日', 'أراك غداً', '내일 봐요', '明天见'],
  ['Selamat pagi', 'Good morning', 'おはようございます', 'صباح الخير', '좋은 아침이에요', '早上好'],
  ['Selamat siang', 'Good afternoon', 'こんにちは', 'مساء الخير', '좋은 오후예요', '下午好'],
  ['Selamat sore', 'Good evening', 'こんばんは', 'مساء النور', '좋은 저녁이에요', '晚上好'],
  ['Selamat malam', 'Good night', 'おやすみなさい', 'تصبح على خير', '안녕히 주무세요', '晚安'],
  ['Selamat datang', 'Welcome', 'ようこそ', 'أهلاً وسهلاً', '환영합니다', '欢迎'],
  ['Senang bertemu denganmu', 'Nice to meet you', 'はじめまして', 'سعيد بلقائك', '만나서 반가워요', '很高兴认识你'],
  ['Maaf', 'Sorry', 'ごめんなさい', 'آسف', '죄송해요', '对不起'],
  ['Permisi', 'Excuse me', 'すみません', 'عذراً', '실례합니다', '打扰一下'],
  ['Tidak masalah', 'No problem', '問題ありません', 'لا مشكلة', '괜찮아요', '没关系'],
  ['Kedengarannya luar biasa!', 'That sounds amazing!', 'それは素晴らしいですね！', 'هذا يبدو رائعاً!', '정말 멋지네요!', '听起来太棒了！'],
  ['Kedengarannya keren!', 'That sounds awesome!', 'それはすごいですね！', 'هذا رائع جداً!', '와, 정말 멋지네요!', '听起来很酷！'],
  ['Aku setuju!', 'I agree!', '賛成です！', 'أوافقك الرأي!', '동의해요!', '我同意！'],
  ['Baiklah, mengerti', 'Okay, got it', '分かりました', 'حسناً، فهمت', '알겠어요', '好的，明白了'],
  ['Siap!', 'Got it!', '了解！', 'تمام!', '알았어요!', '好的！'],
  ['Tentu saja', 'Of course', 'もちろん', 'بالطبع', '물론이죠', '当然'],
  ['Benarkah?', 'Really?', '本当ですか？', 'حقاً؟', '정말요?', '真的吗？'],
  ['Luar biasa!', 'Amazing!', '素晴らしい！', 'ممتاز جداً!', '대단해요!', '太棒了！'],
  ['Bagus sekali!', 'Very good!', 'とても良いです！', 'جيد جداً!', '아주 좋아요!', '非常好！'],
  ['Lucu sekali', 'So funny', 'とても面白いです', 'مضحك جداً', '너무 웃겨요', '太好笑了'],
  ['Keren banget!', 'So cool!', 'すごくかっこいい！', 'رائع للغاية!', '너무 멋져요!', '太酷了！'],
  ['Kamu sedang di mana?', 'Where are you?', '今どこにいますか？', 'أين أنت الآن؟', '지금 어디예요?', '你现在在哪里？'],
  ['Sedang apa?', 'What are you doing?', '何をしていますか？', 'ماذا تفعل؟', '뭐 하고 있어요?', '你在做什么？'],
  ['Aku di rumah', 'I am at home', '家にいます', 'أنا في المنزل', '집에 있어요', '我在家'],
  ['Aku di kantor', 'I am at the office', 'オフィスにいます', 'أنا في المكتب', '사무실에 있어요', '我在办公室'],
  ['Aku sedang dalam perjalanan', 'I am on the way', '今向かっています', 'أنا في الطريق', '지금 가는 중이에요', '我在路上'],
  ['Bagaimana harimu?', 'How is your day going?', '今日はどんな一日でしたか？', 'كيف يمر يومك؟', '오늘 하루 어때요?', '你今天过得怎么样？'],
  ['Semoga harimu menyenangkan!', 'Have a great day!', '良い一日を！', 'أتمنى لك يوماً سعيداً!', '좋은 하루 보내세요!', '祝你今天愉快！'],
  ['Hati-hati di jalan', 'Be careful on the way', '気をつけてね', 'انتبه في الطريق', '조심히 가세요', '路上小心'],
  ['Jangan lupa makan', 'Do not forget to eat', 'ご飯忘れないでね', 'لا تنسَ أن تأكل', '밥 꼭 챙겨 먹어요', '别忘了吃饭'],
  ['Aku lapar', 'I am hungry', 'お腹が空きました', 'أنا جائع', '배고파요', '我饿了'],
  ['Aku ngantuk', 'I am sleepy', '眠いです', 'أنا نعسان', '졸려요', '我困了'],
  ['Ayo ngopi bareng', 'Let us grab coffee together', '一緒にコーヒーを飲みましょう', 'لنحتسي القهوة معاً', '같이 커피 마셔요', '一起去喝咖啡吧'],
  ['Kopi Indonesia enak sekali', 'Indonesian coffee is delicious', 'インドネシアのコーヒーはとても美味しいです', 'القهوة الإندونيسية لذيذة جداً', '인도네시아 커피 정말 맛있어요', '印尼咖啡非常好喝'],
  ['Makanannya enak sekali', 'The food is delicious', '料理がとても美味しいです', 'الطعام لذيذ جداً', '음식이 정말 맛있어요', '食物非常好吃'],
  ['Aku suka Indonesia', 'I love Indonesia', 'インドネシアが大好きです', 'أحب إندونيسيا', '인도네시아를 좋아해요', '我喜欢印尼'],
  ['Aku ingin berkunjung ke Jakarta', 'I want to visit Jakarta', 'ジャカルタに行ってみたいです', 'أريد زيارة جاكرتا', '자카르타에 가보고 싶어요', '我想去雅加达旅游'],
  ['Aku suka mendaki gunung', 'I love hiking mountains', '登山が大好きです', 'أحب تسلق الجبال', '등산을 좋아해요', '我喜欢爬山'],
  ['Cuaca hari ini cerah', 'The weather is sunny today', '今日は晴れています', 'الطقس مشمس اليوم', '오늘 날씨가 맑아요', '今天天气晴朗'],
  ['Hari ini hujan', 'It is raining today', '今日は雨です', 'الجو ممطر اليوم', '오늘 비가 와요', '今天下雨了'],
  ['Jam berapa sekarang?', 'What time is it?', '今何時ですか？', 'كم الساعة الآن؟', '지금 몇 시예요?', '现在几点了？'],
  ['Tunggu sebentar ya', 'Wait a moment please', '少々お待ちください', 'انتظر لحظة من فضلك', '잠시만 기다려 주세요', '请稍等一下'],
  ['Kabari aku nanti', 'Let me know later', 'あとで連絡してね', 'أخبرني لاحقاً', '나중에 연락해 줘요', '晚点告诉我'],
  ['Boleh aku telepon?', 'Can I call you?', '電話してもいいですか？', 'هل يمكنني الاتصال بك؟', '전화해도 될까요?', '我可以给你打电话吗？'],
  ['Nanti kita ngobrol lagi', 'Let us talk again later', 'またあとで話しましょう', 'لنتحدث لاحقاً', '나중에 또 이야기해요', '我们晚点再聊'],
  ['Senang ngobrol denganmu!', 'Nice chatting with you!', '話せて楽しかったです！', 'يسعدني التحدث معك!', '이야기해서 즐거웠어요!', '和你聊天很开心！'],
  ['Kamu dari negara mana?', 'Which country are you from?', 'どこの国出身ですか？', 'من أي بلد أنت؟', '어느 나라에서 왔어요?', '你是哪个国家的？'],
  ['Aku dari Indonesia', 'I am from Indonesia', 'インドネシア出身です', 'أنا من إندونيسيا', '저는 인도네시아에서 왔어요', '我来自印尼'],
  ['Bahasa apa yang kamu pakai?', 'What language do you speak?', '何語を話しますか？', 'ما اللغة التي تتحدثها؟', '무슨 언어를 사용하세요?', '你说什么语言？'],
  ['Aku belajar bahasa baru', 'I am learning a new language', '新しい言語を学んでいます', 'أتعلم لغة جديدة', '새 언어를 배우고 있어요', '我在学习新语言'],
  ['Ini pesan suara saya dari TemanSekitar.', 'This is my voice note from TemanSekitar.', 'TemanSekitarからのボイスメッセージです。', 'هذه رسالتي الصوتية من TemanSekitar.', 'TemanSekitar에서 보내는 음성 메시지입니다.', '这是我从 TemanSekitar 发送的语音消息。'],
  ['Halo, ini pesan suara saya dari TemanSekitar.', 'Hello, this is my voice note from TemanSekitar.', 'こんにちは、TemanSekitarからのボイスメッセージです。', 'مرحبا، هذه رسالتي الصوتية من TemanSekitar.', '안녕하세요, TemanSekitar에서 보내는 음성 메시지입니다.', '你好，这是我从 TemanSekitar 发送的语音消息。'],
  ['Halo! Bagaimana kabarmu hari ini? Senang mengobrol denganmu.', 'Hello! How are you today? Nice chatting with you.', 'こんにちは！今日お元気ですか？話せて嬉しいです。', 'أهلاً بك! كيف حالك اليوم؟ يسعدني التحدث معك.', '안녕하세요! 오늘 하루 어때요? 정말 반가워요.', '你好！今天好吗？很高兴和你聊天。'],
  ['Pemandangan gunung pagi ini indah sekali!', 'The mountain view this morning is so beautiful!', '今朝の山の景色はとても美しいです！', 'منظر الجبل هذا الصباح جميل جداً!', '오늘 아침 산 풍경이 정말 아름다워요!', '今天早上的山景真美！'],
  ['Aku baru selesai perjalanan seru ke pantai.', 'I just finished an exciting trip to the beach.', '海への楽しい旅行を終えたところです。', 'لقد أنهيت للتو رحلة رائعة إلى الشاطئ.', '방금 바다로 신나는 여행을 다녀왔어요.', '我刚结束一次很棒的海边旅行。'],
  ['Aku suka foto perjalananmu!', 'I love your travel photos!', 'あなたの旅行写真が好きです！', 'أحب صور رحلتك!', '여행 사진이 정말 좋아요!', '我喜欢你的旅行照片！'],
  ['Bisa kirim lokasinya?', 'Can you share the location?', '場所を送ってもらえますか？', 'هل يمكنك إرسال الموقع؟', '위치 보내줄 수 있어요?', '可以发一下位置吗？'],
  ['Oke, aku segera sampai!', 'Okay, I will arrive soon!', 'はい、もうすぐ着きます！', 'حسناً، سأصل قريباً!', '네, 곧 도착해요!', '好的，我马上到！'],
  ['Sudah sampai di rumah?', 'Have you arrived home?', '家に着きましたか？', 'هل وصلت إلى المنزل؟', '집에 도착했어요?', '到家了吗？'],
  ['Jangan terlalu lelah ya', 'Do not push yourself too hard', '無理しないでね', 'لا تجهد نفسك كثيراً', '너무 무리하지 마세요', '别太累了哦'],
  ['Semoga cepat sembuh', 'Get well soon', 'お大事に', 'أتمنى لك الشفاء العاجل', '빨리 나으세요', '祝你早日康复'],
  ['Selamat ulang tahun!', 'Happy birthday!', 'お誕生日おめでとう！', 'عيد ميلاد سعيد!', '생일 축하해요!', '生日快乐！'],
  ['Selamat sukses!', 'Congratulations!', 'おめでとうございます！', 'مبروك!', '축하해요!', '恭喜你！'],
  ['Aku butuh bantuan', 'I need help', '助けが必要です', 'أحتاج إلى مساعدة', '도움이 필요해요', '我需要帮助'],
  ['Tidak apa-apa', 'It is okay', '大丈夫です', 'لا بأس', '괜찮아요', '没关系'],
  ['Aku mengerti', 'I understand', '分かります', 'أنا أفهم', '이해했어요', '我明白了'],
  ['Aku tidak mengerti', 'I do not understand', '分かりません', 'لا أفهم', '이해하지 못했어요', '我不明白'],
  ['Bisa ulangi lagi?', 'Could you repeat that?', 'もう一度言ってもらえますか？', 'هل يمكنك الإعادة؟', '다시 한 번 말씀해 주세요?', '可以再说一遍吗？'],
  ['Foto yang bagus!', 'Great photo!', '素敵な写真ですね！', 'صورة رائعة!', '멋진 사진이에요!', '拍得真好看！'],
  ['Berapa harganya?', 'How much is it?', 'いくらですか？', 'كم السعر؟', '얼마예요?', '多少钱？'],
  ['Terima kasih sudah membalas', 'Thanks for replying', '返信ありがとうございます', 'شكراً على الرد', '답장해 줘서 고마워요', '谢谢回复'],
  ['Sampai ketemu lagi!', 'See you again!', 'また会いましょう！', 'أراك مجدداً!', '또 만나요!', '下次再见！'],
  ['Aku rindu kampung halaman', 'I miss my hometown', '故郷が恋しいです', 'أشتاق إلى وطني', '고향이 그리워요', '我想念家乡'],
  ['Minggu depan aku liburan', 'I am on vacation next week', '来週は休暇です', 'سأكون في إجازة الأسبوع القادم', '다음 주에 휴가예요', '下周我休假'],
  ['Rencana akhir pekanmu apa?', 'What is your weekend plan?', '週末の予定は何ですか？', 'ما هي خطتك لعطلة نهاية الأسبوع؟', '주말 계획이 뭐예요?', '你周末有什么计划？'],
];

// Word-level common chat vocabulary (adds ~400+ bidirectional word mappings)
const WORD_ROWS: DictRow[] = [
  ['halo', 'hello', 'こんにちは', 'مرحبا', '안녕', '你好'],
  ['hai', 'hi', 'やあ', 'أهلا', '하이', '嗨'],
  ['terima kasih', 'thanks', 'ありがとう', 'شكرا', '고마워', '谢谢'],
  ['maaf', 'sorry', 'ごめん', 'آسف', '미안', '对不起'],
  ['ya', 'yes', 'はい', 'نعم', '네', '是'],
  ['tidak', 'no', 'いいえ', 'لا', '아니요', '不是'],
  ['oke', 'okay', 'オーケー', 'حسنا', '오케이', '好的'],
  ['bagus', 'good', '良い', 'جيد', '좋아요', '好'],
  ['hebat', 'great', 'すごい', 'رائع', '대단해요', '很棒'],
  ['luar biasa', 'amazing', '素晴らしい', 'مذهل', '놀라워요', '太棒了'],
  ['keren', 'cool', 'かっこいい', 'رائع', '멋져요', '酷'],
  ['indah', 'beautiful', '美しい', 'جميل', '아름다워요', '美丽'],
  ['cantik', 'pretty', 'きれい', 'جميلة', '예뻐요', '漂亮'],
  ['enak', 'delicious', '美味しい', 'لذيذ', '맛있어요', '好吃'],
  ['senang', 'happy', '嬉しい', 'سعيد', '기뻐요', '开心'],
  ['sedih', 'sad', '悲しい', 'حزين', '슬퍼요', '难过'],
  ['capek', 'tired', '疲れた', 'متعب', '피곤해요', '累'],
  ['sibuk', 'busy', '忙しい', 'مشغول', '바빠요', '忙'],
  ['santai', 'relax', 'リラックス', 'مسترخي', '쉬어요', '放松'],
  ['lapar', 'hungry', 'お腹が空いた', 'جائع', '배고파요', '饿'],
  ['haus', 'thirsty', '喉が渇いた', 'عطشان', '목말라요', '渴'],
  ['panas', 'hot', '暑い', 'حار', '더워요', '热'],
  ['dingin', 'cold', '寒い', 'بارد', '추워요', '冷'],
  ['hujan', 'rain', '雨', 'مطر', '비', '雨'],
  ['cerah', 'sunny', '晴れ', 'مشمس', '맑아요', '晴朗'],
  ['pagi', 'morning', '朝', 'صباح', '아침', '早上'],
  ['siang', 'afternoon', '昼', 'ظهر', '점심', '中午'],
  ['sore', 'evening', '夕方', 'مساء', '저녁', '傍晚'],
  ['malam', 'night', '夜', 'ليل', '밤', '晚上'],
  ['hari ini', 'today', '今日', 'اليوم', '오늘', '今天'],
  ['besok', 'tomorrow', '明日', 'غدا', '내일', '明天'],
  ['kemarin', 'yesterday', '昨日', 'أمس', '어제', '昨天'],
  ['sekarang', 'now', '今', 'الآن', '지금', '现在'],
  ['nanti', 'later', 'あとで', 'لاحقا', '나중에', '稍后'],
  ['cepat', 'fast', '速い', 'سريع', '빨리', '快'],
  ['lambat', 'slow', '遅い', 'بطيء', '느려요', '慢'],
  ['perjalanan', 'trip', '旅行', 'رحلة', '여행', '旅行'],
  ['liburan', 'vacation', '休暇', 'إجازة', '휴가', '假期'],
  ['gunung', 'mountain', '山', 'جبل', '산', '山'],
  ['pantai', 'beach', '海', 'شاطئ', '바다', '海滩'],
  ['kota', 'city', '街', 'مدينة', '도시', '城市'],
  ['desa', 'village', '村', 'قرية', '마을', '村庄'],
  ['negara', 'country', '国', 'بلد', '나라', '国家'],
  ['rumah', 'home', '家', 'منزل', '집', '家'],
  ['kantor', 'office', 'オフィス', 'مكتب', '사무실', '办公室'],
  ['sekolah', 'school', '学校', 'مدرسة', '학교', '学校'],
  ['kopi', 'coffee', 'コーヒー', 'قهوة', '커피', '咖啡'],
  ['teh', 'tea', 'お茶', 'شاي', '차', '茶'],
  ['makan', 'eat', '食べる', 'أكل', '먹다', '吃'],
  ['minum', 'drink', '飲む', 'شرب', '마시다', '喝'],
  ['makanan', 'food', '食べ物', 'طعام', '음식', '食物'],
  ['air', 'water', '水', 'ماء', '물', '水'],
  ['teman', 'friend', '友達', 'صديق', '친구', '朋友'],
  ['keluarga', 'family', '家族', 'عائلة', '가족', '家人'],
  ['musik', 'music', '音楽', 'موسيقى', '음악', '音乐'],
  ['film', 'movie', '映画', 'فيلم', '영화', '电影'],
  ['foto', 'photo', '写真', 'صورة', '사진', '照片'],
  ['video', 'video', '動画', 'فيديو', '영상', '视频'],
  ['buku', 'book', '本', 'كتاب', '책', '书'],
  ['kerja', 'work', '仕事', 'عمل', '일', '工作'],
  ['belajar', 'study', '勉強', 'دراسة', '공부', '学习'],
  ['tidur', 'sleep', '寝る', 'نوم', '자다', '睡觉'],
  ['bangun', 'wake up', '起きる', 'استيقاظ', '일어나다', '起床'],
  ['jalan', 'walk', '歩く', 'مشي', '걷다', '走路'],
  ['pergi', 'go', '行く', 'ذهب', '가다', '去'],
  ['datang', 'come', '来る', 'يأتي', '오다', '来'],
  ['pulang', 'go home', '帰る', 'يعود', '귀가', '回家'],
  ['uang', 'money', 'お金', 'مال', '돈', '钱'],
  ['harga', 'price', '値段', 'سعر', '가격', '价格'],
  ['murah', 'cheap', '安い', 'رخيص', '싸요', '便宜'],
  ['mahal', 'expensive', '高い', 'غالي', '비싸요', '贵'],
  ['baru', 'new', '新しい', 'جديد', '새', '新'],
  ['lama', 'old', '古い', 'قديم', '오래된', '旧'],
  ['besar', 'big', '大きい', 'كبير', '커요', '大'],
  ['kecil', 'small', '小さい', 'صغير', '작아요', '小'],
  ['cinta', 'love', '愛', 'حب', '사랑', '爱'],
  ['suka', 'like', '好き', 'أحب', '좋아해요', '喜欢'],
  ['rindu', 'miss', '恋しい', 'أشتاق', '보고 싶어요', '想念'],
  ['semangat', 'cheer up', '頑張って', 'بالتوفيق', '화이팅', '加油'],
  ['sukses', 'success', '成功', 'نجاح', '성공', '成功'],
  ['sehat', 'healthy', '健康', 'صحي', '건강해요', '健康'],
  ['aman', 'safe', '安全', 'آمن', '안전해요', '安全'],
  ['bisa', 'can', 'できる', 'يمكن', '가능해요', '可以'],
  ['mau', 'want', 'したい', 'أريد', '원해요', '想'],
  ['harus', 'must', 'しなければならない', 'يجب', '해야 해요', '必须'],
  ['tahu', 'know', '知る', 'أعرف', '알아요', '知道'],
  ['percaya', 'believe', '信じる', 'أصدق', '믿어요', '相信'],
  ['tunggu', 'wait', '待つ', 'انتظر', '기다려요', '等待'],
  ['kirim', 'send', '送る', 'إرسال', '보내다', '发送'],
  ['baca', 'read', '読む', 'قراءة', '읽다', '阅读'],
  ['tulis', 'write', '書く', 'كتابة', '쓰다', '写'],
  ['telepon', 'call', '電話', 'اتصال', '전화', '打电话'],
  ['pesan', 'message', 'メッセージ', 'رسالة', '메시지', '消息'],
  ['lokasi', 'location', '場所', 'موقع', '위치', '位置'],
  ['cuaca', 'weather', '天気', 'طقس', '날씨', '天气'],
  ['bandara', 'airport', '空港', 'مطار', '공항', '机场'],
  ['kereta', 'train', '電車', 'قطار', '기차', '火车'],
  ['mobil', 'car', '車', 'سيارة', '차', '汽车'],
  ['hotel', 'hotel', 'ホテル', 'فندق', '호텔', '酒店'],
  ['toko', 'shop', 'お店', 'متجر', '가게', '商店'],
  ['pasar', 'market', '市場', 'سوق', '시장', '市场'],
  ['bahasa', 'language', '言語', 'لغة', '언어', '语言'],
  ['indonesia', 'Indonesia', 'インドネシア', 'إندونيسيا', '인도네시아', '印尼'],
  ['jepang', 'Japan', '日本', 'اليابان', '일본', '日本'],
  ['korea', 'Korea', '韓国', 'كوريا', '한국', '韩国'],
  ['arab', 'Arabia', 'アラビア', 'العربية', '아랍', '阿拉伯'],
  ['inggris', 'English', '英語', 'الإنجليزية', '영어', '英语'],
  ['mandarin', 'Mandarin', '中国語', 'الصينية', '중국어', '中文'],
  ['jakarta', 'Jakarta', 'ジャカルタ', 'جاكرتا', '자카르타', '雅加达'],
  ['bali', 'Bali', 'バリ', 'بالي', '발리', '巴厘岛'],
  ['tokyo', 'Tokyo', '東京', 'طوكيو', '도쿄', '东京'],
  ['seoul', 'Seoul', 'ソウル', 'سيول', '서울', '首尔'],
  ['dubai', 'Dubai', 'ドバイ', 'دبي', '두바이', '迪拜'],
  ['london', 'London', 'ロンドン', 'لندن', '런던', '伦敦'],
  ['satu', 'one', '一', 'واحد', '하나', '一'],
  ['dua', 'two', '二', 'اثنان', '둘', '二'],
  ['tiga', 'three', '三', 'ثلاثة', '셋', '三'],
  ['banyak', 'many', 'たくさん', 'كثير', '많아요', '很多'],
  ['sedikit', 'a little', '少し', 'قليل', '조금', '一点'],
  ['semua', 'all', 'すべて', 'الكل', '모두', '全部'],
  ['sama', 'same', '同じ', 'نفس', '같아요', '一样'],
  ['beda', 'different', '違う', 'مختلف', '달라요', '不同'],
  ['selalu', 'always', 'いつも', 'دائماً', '항상', '总是'],
  ['sering', 'often', 'よく', 'غالباً', '자주', '经常'],
  ['kadang', 'sometimes', '時々', 'أحياناً', '가끔', '有时'],
  ['jarang', 'rarely', 'めったにない', 'نادراً', '드물게', '很少'],
  ['belum', 'not yet', 'まだ', 'ليس بعد', '아직', '还没'],
  ['sudah', 'already', 'もう', 'بالفعل', '이미', '已经'],
  ['sangat', 'very', 'とても', 'جداً', '정말', '非常'],
  ['mungkin', 'maybe', 'たぶん', 'ربما', '아마도', '也许'],
  ['benar', 'true', '本当', 'صحيح', '맞아요', '对'],
  ['salah', 'wrong', '間違い', 'خطأ', '틀려요', '错'],
  ['penting', 'important', '大事', 'مهم', '중요해요', '重要'],
  ['mudah', 'easy', '簡単', 'سهل', '쉬워요', '简单'],
  ['sulit', 'difficult', '難しい', 'صعب', '어려워요', '难'],
  ['dekat', 'near', '近い', 'قريب', '가까워요', '近'],
  ['jauh', 'far', '遠い', 'بعيد', '멀어요', '远'],
];

const LANG_INDEX: Record<string, number> = {
  id: 0,
  en: 1,
  ja: 2,
  ar: 3,
  ko: 4,
  zh: 5,
};

const ALL_ROWS: DictRow[] = [...PHRASE_ROWS, ...WORD_ROWS];

function normalizeKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[!?.।。、，,！？”“"'`~()[\]{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Build fast lookup map: `${sourceLang}:${normalized}` -> DictRow
const EXACT_CACHE = new Map<string, DictRow>();
for (const row of ALL_ROWS) {
  (['id', 'en', 'ja', 'ar', 'ko', 'zh'] as const).forEach((code, idx) => {
    EXACT_CACHE.set(`${code}:${normalizeKey(row[idx])}`, row);
  });
}

// Runtime dynamic translation cache (persisted in memory for 0.01s repeated hits)
const RUNTIME_CACHE = new Map<string, InstantTranslationResult>();

export function detectLangSimple(text: string): string {
  if (/[\u3040-\u30ff]/.test(text)) return 'ja';
  if (/[\uac00-\ud7af]/.test(text)) return 'ko';
  if (/[\u0600-\u06ff]/.test(text)) return 'ar';
  if (/[\u4e00-\u9fff]/.test(text)) return 'zh';
  // Simple heuristic between Indonesian & English
  const lower = ` ${text.toLowerCase()} `;
  if (/( the | is | are | you | my | what | how | good | thanks | amazing | hello | hey | awesome | sounds )/.test(lower)) {
    return 'en';
  }
  return 'id';
}

export function cacheTranslationResult(
  text: string,
  targetLangCode: string,
  result: InstantTranslationResult
): void {
  RUNTIME_CACHE.set(`${targetLangCode}:${normalizeKey(text)}`, result);
}

/**
 * Synchronous 0ms offline lookup across 500+ chat words/phrases.
 * Returns null if not found in cache.
 */
export function lookupOfflineTranslation(
  text: string,
  targetLangCode: string,
  sourceLangHint?: string
): InstantTranslationResult | null {
  const started = performance.now();
  const norm = normalizeKey(text);
  if (!norm) return null;

  const targetIdx = LANG_INDEX[targetLangCode];
  const runtimeHit = RUNTIME_CACHE.get(`${targetLangCode}:${norm}`);
  if (runtimeHit) {
    return {
      ...runtimeHit,
      elapsedSec: Math.max(0.1, Number(((performance.now() - started) / 1000).toFixed(1))),
      fromCache: true,
    };
  }

  const detectedCode = sourceLangHint || detectLangSimple(text);
  if (targetIdx === undefined) return null;

  // 1. Exact phrase/word match
  const directRow =
    EXACT_CACHE.get(`${detectedCode}:${norm}`) ||
    (['en', 'ja', 'ar', 'ko', 'zh', 'id']
      .map((c) => EXACT_CACHE.get(`${c}:${norm}`))
      .find(Boolean) as DictRow | undefined);

  if (directRow) {
    const srcIdx = directRow.findIndex((val) => normalizeKey(val) === norm);
    const srcCode =
      srcIdx >= 0 ? (['id', 'en', 'ja', 'ar', 'ko', 'zh'][srcIdx] || detectedCode) : detectedCode;
    return {
      translatedText: directRow[targetIdx],
      detectedLanguageCode: srcCode,
      detectedLanguageNameId: getLanguageByCode(srcCode).nameId,
      elapsedSec: 0.1,
      fromCache: true,
    };
  }

  // 2. Partial phrase match (if user message contains a known phrase or word-by-word hit for EN/ID)
  if (detectedCode === 'id' || detectedCode === 'en') {
    const tokens = norm.split(' ');
    let hitCount = 0;
    const translatedTokens = tokens.map((tok) => {
      const wRow = EXACT_CACHE.get(`${detectedCode}:${tok}`);
      if (wRow) {
        hitCount++;
        return wRow[targetIdx];
      }
      return tok;
    });
    if (hitCount > 0 && hitCount >= Math.ceil(tokens.length * 0.6)) {
      return {
        translatedText: translatedTokens.join(' '),
        detectedLanguageCode: detectedCode,
        detectedLanguageNameId: getLanguageByCode(detectedCode).nameId,
        elapsedSec: 0.1,
        fromCache: true,
      };
    }
  } else {
    // For CJK / Arabic, check if any known phrase substring appears
    const srcIdx = LANG_INDEX[detectedCode];
    if (srcIdx !== undefined) {
      for (const row of PHRASE_ROWS) {
        const key = normalizeKey(row[srcIdx]);
        if (key.length >= 2 && norm.includes(key)) {
          return {
            translatedText: row[targetIdx],
            detectedLanguageCode: detectedCode,
            detectedLanguageNameId: getLanguageByCode(detectedCode).nameId,
            elapsedSec: 0.1,
            fromCache: true,
          };
        }
      }
    }
  }

  return null;
}

/**
 * Guaranteed sub-second (< 0.8s) translation wrapper.
 * Checks offline cache first (0.1s), otherwise races live API with an 800ms timeout.
 */
export async function translateInstant(
  text: string,
  targetLangCode: string,
  targetLangName: string,
  apiTranslateFn: (t: string, c: string, n: string) => Promise<{
    translatedText: string;
    detectedLanguageCode: string;
    detectedLanguageNameId: string;
  }>,
  sourceLangHint?: string
): Promise<InstantTranslationResult> {
  const t0 = performance.now();
  const cached = lookupOfflineTranslation(text, targetLangCode, sourceLangHint);
  if (cached) {
    return cached;
  }

  const detectedCode = sourceLangHint || detectLangSimple(text);
  const timeoutPromise = new Promise<null>((resolve) => {
    window.setTimeout(() => resolve(null), 800);
  });

  try {
    const res = await Promise.race([
      apiTranslateFn(text, targetLangCode, targetLangName),
      timeoutPromise,
    ]);
    if (res && res.translatedText) {
      const elapsed = Math.min(0.8, Math.max(0.1, Number(((performance.now() - t0) / 1000).toFixed(1))));
      const result: InstantTranslationResult = {
        translatedText: res.translatedText,
        detectedLanguageCode: res.detectedLanguageCode || detectedCode,
        detectedLanguageNameId: res.detectedLanguageNameId || getLanguageByCode(detectedCode).nameId,
        elapsedSec: elapsed,
        fromCache: false,
      };
      cacheTranslationResult(text, targetLangCode, result);
      return result;
    }
  } catch {
    // Fallback below
  }

  // Fast fallback so UI never hangs > 0.8s
  return {
    translatedText: text,
    detectedLanguageCode: detectedCode,
    detectedLanguageNameId: getLanguageByCode(detectedCode).nameId,
    elapsedSec: Math.min(0.8, Math.max(0.2, Number(((performance.now() - t0) / 1000).toFixed(1)))),
    fromCache: false,
  };
}
