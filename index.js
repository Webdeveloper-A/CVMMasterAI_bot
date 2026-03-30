require('dotenv').config();
const { Telegraf, session, Markup } = require('telegraf');
const LocalSession = require('telegraf-session-local');
const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const { HttpsProxyAgent } = require('https-proxy-agent');

const botOptions = {};
if (process.env.HTTPS_PROXY || process.env.HTTP_PROXY) {
  const proxyUrl = process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
  botOptions.telegram = { agent: new HttpsProxyAgent(proxyUrl) };
}

const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN, botOptions);

bot.use(new LocalSession({ database: 'sessions.json' }).middleware());

function getUserCV(ctx) {
  if (!ctx.session.cv) {
    ctx.session.cv = {
      step: 'idle',
      name: '',
      profession: '',
      experience: '',
      skills: '',
      education: '',
      languages: ''
    };
  }
  return ctx.session.cv;
}

// Oddiy lekin chiroyli CV template
function generateCVTemplate(cv) {
  return `
# ${cv.name || 'Ism Familiya'}
**${cv.profession || 'Lavozim'}**

## Professional Summary
Tez o‘rganuvchan, natijaga yo‘naltirilgan mutaxassis. ${cv.skills ? cv.skills.split(',').slice(0,6).join(', ') : ''} sohasida tajribaga ega.

## Ta'lim
${cv.education || 'Universitet, Yo‘nalish — Bitirgan yil'}

## Ish Tajribasi
${cv.experience || '• Kompaniya — Lavozim (Yillar)\n• Asosiy vazifalar'}

## Ko'nikmalar
${cv.skills ? cv.skills.split(',').map(s => `• ${s.trim()}`).join('\n') : '• JavaScript\n• React\n• Node.js'}

## Tillar
${cv.languages || '• O‘zbek — Ona tili\n• Ingliz — B2'}
  `.trim();
}

// PDF yaratish funksiyasi
// ====================== YAXSHILANGAN PDF GENERATOR ======================
async function generatePDF(ctx) {
  const cv = getUserCV(ctx);
  const fileName = `CV_${(cv.name || 'User').replace(/\s+/g, '_')}_${Date.now()}.pdf`;
  const filePath = path.join(__dirname, fileName);

  try {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 50, bottom: 50, left: 50, right: 50 }
    });

    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    const primaryColor = '#2563eb';   // Chiroyli ko‘k rang
    const textColor = '#1f2937';
    const lightGray = '#6b7280';

    // ==================== HEADER ====================
    // Ism va kasb
    doc.fillColor(primaryColor)
       .fontSize(32)
       .font('Helvetica-Bold')
       .text(cv.name || 'Ism Familiya', { align: 'center' });

    doc.fillColor(textColor)
       .fontSize(16)
       .font('Helvetica')
       .text(cv.profession || 'Lavozim', { align: 'center' });

    // Rangli chiziq
    doc.moveDown(0.5);
    doc.lineWidth(3)
       .strokeColor(primaryColor)
       .moveTo(100, doc.y)
       .lineTo(495, doc.y)
       .stroke();

    doc.moveDown(1.5);

    // ==================== IKki USTUNLI LAYOUT ====================
    const leftColumnX = 50;
    const rightColumnX = 250;
    const columnWidth = 200;
    let yPosition = doc.y;

    // CHAP USTUN (Kontakt + Ko‘nikmalar + Tillar)
    doc.fillColor(textColor).fontSize(14).font('Helvetica-Bold').text('Kontakt', leftColumnX, yPosition);
    yPosition += 25;

    doc.fontSize(11).font('Helvetica').fillColor(lightGray);
    doc.text('Telefon: +998 XX XXX XX XX', leftColumnX, yPosition);
    yPosition += 18;
    doc.text('Email: example@email.com', leftColumnX, yPosition);
    yPosition += 18;
    doc.text('Shahar: Toshkent', leftColumnX, yPosition);
    yPosition += 35;

    // Ko‘nikmalar
    doc.fillColor(textColor).fontSize(14).font('Helvetica-Bold').text('Ko‘nikmalar', leftColumnX, yPosition);
    yPosition += 20;

    doc.fontSize(11).font('Helvetica').fillColor(textColor);
    if (cv.skills) {
      const skillsList = cv.skills.split(',').map(s => s.trim());
      skillsList.forEach(skill => {
        doc.text(`• ${skill}`, leftColumnX + 10, yPosition);
        yPosition += 18;
      });
    }
    yPosition += 20;

    // Tillar
    doc.fillColor(textColor).fontSize(14).font('Helvetica-Bold').text('Tillar', leftColumnX, yPosition);
    yPosition += 20;
    doc.fontSize(11).fillColor(textColor);
    if (cv.languages) {
      const langs = cv.languages.split(',').map(l => l.trim());
      langs.forEach(lang => {
        doc.text(`• ${lang}`, leftColumnX + 10, yPosition);
        yPosition += 18;
      });
    }

    // O‘NG USTUN (Ta’lim + Tajriba)
    yPosition = doc.y - 120;  // chap ustun bilan sinxronlashtirish uchun

    // Ta'lim
    doc.fillColor(textColor).fontSize(14).font('Helvetica-Bold')
       .text('Ta\'lim', rightColumnX, yPosition);
    yPosition += 25;

    doc.fontSize(11).font('Helvetica').fillColor(textColor);
    doc.text(cv.education || 'Ta’lim ma’lumotlari kiritilmagan', rightColumnX, yPosition, { width: columnWidth });
    yPosition += 50;

    // Ish Tajribasi
    doc.fillColor(textColor).fontSize(14).font('Helvetica-Bold')
       .text('Ish Tajribasi', rightColumnX, yPosition);
    yPosition += 25;

    doc.fontSize(11).fillColor(textColor);
    if (cv.experience) {
      doc.text(cv.experience, rightColumnX, yPosition, { width: columnWidth, align: 'left' });
    } else {
      doc.text('Tajriba ma’lumotlari kiritilmagan', rightColumnX, yPosition);
    }

    doc.end();

    // Fayl yuborish
    stream.on('finish', async () => {
      await ctx.replyWithDocument({ source: filePath }, {
        caption: `✅ Sizning professional CV'ingiz tayyor!\n📄 ${fileName}\n\nDizayn yaxshilandi!`
      });

      setTimeout(() => {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      }, 10000);
    });

  } catch (err) {
    console.error('PDF yaratish xatosi:', err);
    ctx.reply('❌ PDF yaratishda xatolik yuz berdi. Iltimos, qaytadan urinib ko‘ring.');
  }
}

// ====================== BOT KOMANDALARI ======================

bot.start((ctx) => {
  ctx.reply(
    `👋 Salom, ${ctx.from.first_name}!\n\n` +
    `AI CV Builder ga xush kelibsiz!\n` +
    `Yangi professional CV yaratish uchun /newcv deb yozing.`
  );
});

bot.command('newcv', (ctx) => {
  const cv = getUserCV(ctx);
  cv.step = 'name';
  ctx.reply(`✅ Yangi CV yaratish boshlandi!\n\n1. Ism va familiyangizni to‘liq yozing:`);
});

bot.on('text', (ctx) => {
  const cv = getUserCV(ctx);
  const text = ctx.message.text.trim();

  if (cv.step === 'idle') {
    return ctx.reply('Yangi CV yaratish uchun /newcv deb yozing.');
  }

  switch (cv.step) {
    case 'name':
      cv.name = text;
      cv.step = 'profession';
      ctx.reply('2. Kasbingiz yoki lavozimingiz nima?');
      break;

    case 'profession':
      cv.profession = text;
      cv.step = 'experience';
      ctx.reply('3. Ish tajribangizni qisqacha tavsiflang:');
      break;

    case 'experience':
      cv.experience = text;
      cv.step = 'skills';
      ctx.reply('4. Asosiy ko‘nikmalaringizni vergul bilan ajratib yozing:');
      break;

    case 'skills':
      cv.skills = text;
      cv.step = 'education';
      ctx.reply('5. Ta’limingiz haqida ma’lumot bering:');
      break;

    case 'education':
      cv.education = text;
      cv.step = 'languages';
      ctx.reply('6. Biladigan tillaringiz va darajalarini yozing:');
      break;

    case 'languages':
      cv.languages = text;
      cv.step = 'idle';

      const cvText = generateCVTemplate(cv);
      ctx.session.cvMarkdown = cvText;

      ctx.replyWithMarkdown(cvText);

      // PDF tugmasi
      ctx.reply(
        '📄 CV tayyor! Endi uni PDF formatida yuklab olishingiz mumkin.',
        Markup.inlineKeyboard([
          Markup.button.callback('📄 PDF yuklab olish', 'get_pdf')
        ])
      );
      break;
  }
});

// Tugma bosilganda
bot.action('get_pdf', async (ctx) => {
  await ctx.answerCbQuery('PDF yaratilmoqda...');
  await generatePDF(ctx);
});

// Botni ishga tushirish
bot.launch()
  .then(() => console.log('🚀 AI CV Builder Bot 4-qadam bilan ishga tushdi! PDF funksiyasi qo‘shildi.'))
  .catch((err) => console.error('Xatolik:', err));

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));