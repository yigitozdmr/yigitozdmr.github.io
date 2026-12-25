export type Lang = 'tr' | 'en';
export type Text = string | { tr: string; en: string };

export const t = (value: Text, lang: Lang) => (typeof value === 'string' ? value : value[lang]);
export const otherLang = (lang: Lang): Lang => (lang === 'tr' ? 'en' : 'tr');

export const homePath = (lang: Lang) => (lang === 'tr' ? '/' : '/en/');
export const projectPath = (lang: Lang, slug: string) =>
  lang === 'tr' ? `/projeler/${slug}/` : `/en/projects/${slug}/`;

/** The Turkish CV is the only version Yiğit has supplied, so both languages link to it. */
export const cvPath = '/cv/Yigit-Ozdemir-CV-TR.pdf';

const tr = {
  locale: 'tr_TR',
  skip: 'İçeriğe geç',
  menu: 'Menü',
  sections: { projects: 'Projeler', experience: 'Deneyim', skills: 'Yetkinlikler', education: 'Eğitim', contact: 'İletişim' },
  ids: { projects: 'projeler', experience: 'deneyim', skills: 'yetkinlikler', education: 'egitim', contact: 'iletisim' },
  switchLang: 'English',
  theme: 'Açık veya koyu temaya geç',
  cv: 'CV indir',
  cvNote: 'PDF, Türkçe',
  email: 'E-posta gönder',
  plotTitle: 'Neden görüşmeliyiz?',
  plotBase: 'Başlangıç: yığındaki bir CV',
  plotResult: 'Görüşelim',
  plotNote:
    'Bitirme projemde model kararlarını SHAP grafikleriyle açıklıyorum. Bu özet de aynı biçimde: her adım bir kanıt. Adımların uzunluğu temsilî.',
  portrait: 'Yiğit Özdemir’in portresi',
  mine: 'Turuncu adımlar benim geliştirdiğim kısımlar.',
  readCase: 'Projenin ayrıntıları',
  repo: 'GitHub’da kodu gör',
  live: 'Canlı sürümü aç',
  moreProjects: 'Diğer projeler',
  tech: 'Teknolojiler',
  usedIn: 'Kullandığım yer',
  problem: 'Problem',
  solution: 'Çözüm',
  myRole: 'Benim rolüm',
  result: 'Sonuç',
  flow: 'Nasıl çalışıyor',
  back: 'Tüm projeler',
  next: 'Sıradaki proje',
  source: 'Bu sitenin kodu',
  notFoundTitle: 'Bu sayfa yok',
};

const en: typeof tr = {
  locale: 'en_US',
  skip: 'Skip to content',
  menu: 'Menu',
  sections: { projects: 'Projects', experience: 'Experience', skills: 'Skills', education: 'Education', contact: 'Contact' },
  ids: { projects: 'projects', experience: 'experience', skills: 'skills', education: 'education', contact: 'contact' },
  switchLang: 'Türkçe',
  theme: 'Switch between light and dark theme',
  cv: 'Download CV',
  cvNote: 'PDF, in Turkish',
  email: 'Send an email',
  plotTitle: 'Why should we talk?',
  plotBase: 'Start: one CV in the pile',
  plotResult: 'Let’s talk',
  plotNote:
    'My graduation project explains model decisions with SHAP plots. This summary borrows the format: every step is a piece of evidence. Step lengths are illustrative.',
  portrait: 'Portrait of Yiğit Özdemir',
  mine: 'Amber steps are the parts I built.',
  readCase: 'Read the case study',
  repo: 'See the code on GitHub',
  live: 'Open the live version',
  moreProjects: 'More projects',
  tech: 'Technologies',
  usedIn: 'Where I used it',
  problem: 'Problem',
  solution: 'Solution',
  myRole: 'My role',
  result: 'Result',
  flow: 'How it works',
  back: 'All projects',
  next: 'Next project',
  source: 'Source of this site',
  notFoundTitle: 'This page does not exist',
};

export const ui = { tr, en };
