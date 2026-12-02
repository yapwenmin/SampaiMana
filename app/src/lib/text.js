// Fixed, checked wording. The app never generates advice: every action comes from here.

export const ACTIONS = {
  pantau: {
    ms: [
      'Ikut amaran rasmi JPS, MetMalaysia dan NADMA.',
      'Cas telefon dan lampu suluh.',
      'Simpan dokumen penting dalam beg kalis air.',
    ],
    en: [
      'Follow official JPS, MetMalaysia and NADMA warnings.',
      'Charge your phone and torch.',
      'Put important documents in a waterproof bag.',
    ],
  },
  bersedia: {
    ms: [
      'Alihkan kereta dan motosikal ke tempat tinggi.',
      'Angkat barang berharga lebih tinggi daripada paras air yang dijangka.',
      'Jenguk jiran warga emas dan sediakan beg kecemasan.',
    ],
    en: [
      'Move the car and motorcycle to higher ground.',
      'Lift valuables above the expected water level.',
      'Check on elderly neighbours and pack an emergency bag.',
    ],
  },
  pindah: {
    ms: [
      'Pindah sekarang ke pusat pemindahan sementara (PPS): {centre}.',
      'Tutup suis utama elektrik sebelum keluar.',
      'Bawa ubat, dokumen dan telefon. Bantu jiran warga emas.',
    ],
    en: [
      'Leave now for the relief centre (PPS): {centre}.',
      'Switch off the main electricity before leaving.',
      'Take medicine, documents and your phone. Help elderly neighbours.',
    ],
  },
};

export const LEVEL_TITLE = {
  pantau: { ms: 'Pantau', en: 'Watch' },
  bersedia: { ms: 'Bersedia', en: 'Get ready' },
  pindah: { ms: 'Pindah sekarang', en: 'Leave now' },
};

export const CONF_TEXT = {
  tinggi: { ms: 'keyakinan tinggi', en: 'high confidence' },
  sederhana: { ms: 'keyakinan sederhana', en: 'medium confidence' },
  rendah: { ms: 'keyakinan rendah', en: 'low confidence' },
};

export const OFFICIAL_TEXT = {
  normal: { ms: 'Normal', en: 'Normal' },
  waspada: { ms: 'Waspada', en: 'Alert' },
  amaran: { ms: 'Amaran', en: 'Warning' },
  bahaya: { ms: 'Bahaya', en: 'Danger' },
};

export const LOW_CONF_NOTE = {
  ms: 'Tiada rekod banjir lalu yang cukup dekat dengan rumah anda, atau sungai lebih tinggi daripada mana-mana banjir lalu. Anggap ini panduan kasar.',
  en: 'No past flood recorded close enough to your house, or the river is higher than any past flood. Treat this as a rough guide.',
};

export const OFFICIAL_FIRST = {
  ms: 'Jika pihak berkuasa mengarahkan pemindahan, ikut arahan itu.',
  en: 'If the authorities order an evacuation, follow that order.',
};

export function actionsFor(level, lang, centreName) {
  return ACTIONS[level][lang].map((a) => a.replace('{centre}', centreName));
}

/** The alert message, as sent to Telegram and shown in the app. */
export function alertMessage({ level, who, range, time, conf, official, centre }, lang = 'ms') {
  const lines =
    lang === 'en'
      ? [
          `SampaiMana: ${LEVEL_TITLE[level].en.toUpperCase()}`,
          `${who}: likely ${range}${time ? `, ${time}` : ''} (${CONF_TEXT[conf].en}).`,
          `Official river level: ${OFFICIAL_TEXT[official].en}.`,
        ]
      : [
          `SampaiMana: ${LEVEL_TITLE[level].ms.toUpperCase()}`,
          `${who}: dijangka ${range}${time ? `, ${time}` : ''} (${CONF_TEXT[conf].ms}).`,
          `Paras sungai rasmi: ${OFFICIAL_TEXT[official].ms}.`,
        ];
  actionsFor(level, lang, centre).forEach((a, i) => lines.push(`${i + 1}. ${a}`));
  lines.push(OFFICIAL_FIRST[lang]);
  return lines.join('\n');
}
