const schoepsOmni = 'https://schoeps.de/en/products/colette/capsules/omnis/';
const mkhSpecs = 'https://docs.cloud.sennheiser.com/en-us/mkh-8000/';
const mkh8030 = 'https://www.sennheiser.com/globalassets/digizuite/46922-en-mkh_8030_product_specification_v1.1_en.pdf#page=2';
const mkh8090 = 'https://www.sennheiser.com/en-us/catalog/products/microphones/mkh-8090/mkh-8090-506294';
const neumann180 = 'https://www.neumann.com/en-nz/products/microphones/km-184-series-180';
const akg414Manual = 'https://de.akg.com/on/demandware.static/-/Sites-masterCatalog_Harman/default/dw51a5c449/pdfs/AKG_C414XLS_C414XLII_Manual.pdf#page=46';
const shurePencils = 'https://content-files.shure.com/go/catalog/pdf/shure_MIC_2016nov.pdf#page=6';

function mic(id, name, mm, source, grams, weightSource = source) {
  return { id, name, mm, source, grams, weightSource: grams === undefined ? undefined : weightSource };
}

// The 60 g CMC 6 includes 3 mm of thread covered by the capsule.
// Amplifier specs: https://schoeps.de/en/products/colette/microphone-amplifiers/cmc-6.html
function colette(capsule, capsuleMm, source, capsuleGrams = 17) {
  return mic(`schoeps-cmc6-${capsule.toLowerCase().replaceAll(' ', '')}`, `${capsule} + CMC 6`, 116 - 3 + capsuleMm, source, 60 + capsuleGrams);
}

export const micGroups = [
  {
    brand: 'Josephson',
    mics: [
      mic('josephson-c617', 'C617SET + MK221 Capsule', 176, 'https://josephson.com/pdf/c617setds05.pdf#page=1', 120),
    ],
  },
  {
    brand: 'Schoeps',
    mics: [
      colette('MK 2', 22, `${schoepsOmni}mk-2.html`),
      colette('MK 2H', 22, `${schoepsOmni}mk-2h.html`),
      colette('MK 2S', 22, `${schoepsOmni}mk-2s.html`),
      colette('MK 4', 22, 'https://schoeps.de/en/products/colette/capsules/cardioids/mk-4.html'),
      colette('MK 8', 34, 'https://schoeps.de/en/products/colette/capsules/figure-eight/mk-8.html', 18),
      colette('MK 21', 22, 'https://schoeps.de/en/products/colette/capsules/wide-cardioids/mk-21.html'),
      colette('MK 22', 22, 'https://schoeps.de/produkte/colette/kapseln/offene-nieren/mk-22.html'),
      colette('MK 41', 22, 'https://schoeps.de/en/products/colette/capsules/supercardioids/mk-41.html'),
      mic('schoeps-ccm2h-l', 'CCM 2H L', 46, 'https://schoeps.de/en/products/ccm/ccm-microphones/omnis/ccm-2h.html', 33),
      mic('schoeps-ccm4-l', 'CCM 4 L', 46, 'https://schoeps.de/en/products/ccm/ccm-microphones/cardioids/ccm-4.html', 45),
    ],
  },
  {
    brand: 'Sennheiser',
    mics: [
      mic('sennheiser-mkh20', 'MKH 20 P48', 153, 'https://assets.sennheiser.com/global-downloads/file/11549/002857_SpecSheet_MKH_20_P_48_EN.pdf'),
      mic('sennheiser-mkh30', 'MKH 30 P48', 174, 'https://www.sennheiser.com/en-us/catalog/products/microphones/mkh-30/mkh-30-p48-002872'),
      mic('sennheiser-mkh40', 'MKH 40 P48', 153, 'https://assets.sennheiser.com/global-downloads/file/11554/002645_SpecSheet_MKH_40_P_48_EN.pdf'),
      mic('sennheiser-mkh50', 'MKH 50 P48', 153, 'https://assets.sennheiser.com/global-downloads/file/11557/003109__SpecSheet_MKH_50_P48_DE.pdf', 100, 'https://www.sennheiser.com/en-us/catalog/products/mikrofon/mkh-50/mkh-50-p48-003109'),
      mic('sennheiser-mkh8020', 'MKH 8020 + MZX 8000', 75, `${mkhSpecs}specs-mkh8020.html`, 55),
      mic('sennheiser-mkh8030', 'MKH 8030 + MZX 8000', 93, mkh8030, 70),
      mic('sennheiser-mkh8040', 'MKH 8040 + MZX 8000', 75, `${mkhSpecs}specs-mkh8040.html`, 55),
      mic('sennheiser-mkh8050', 'MKH 8050 + MZX 8000', 75, `${mkhSpecs}specs-mkh8050.html`, 55),
      mic('sennheiser-mkh8090', 'MKH 8090 + MZX 8000', 75, mkh8090, 55, 'https://docs.cloud.sennheiser.com/en-us/mkh-8000/specs-mkh8090.html'),
    ],
  },
  {
    brand: 'Line Audio',
    mics: [
      mic('line-audio-omni1', 'Omni1 / OM1', 77, 'https://lineaudio.se/Omni1.html'),
      mic('line-audio-cm4', 'CM4', 77, 'https://lineaudio.se/CM4.html'),
    ],
  },
  {
    brand: 'DPA',
    mics: [
      mic('dpa-2006a', '2006A', 164, 'https://images.thomann.de/pics/atg/atgdata/document/specs/2006a.pdf#page=2', 160),
      mic('dpa-2006c', '2006C', 58, 'https://images.thomann.de/pics/atg/atgdata/document/specs/273584.pdf#page=2', 60),
      mic('dpa-4003', '4003 (B&K / DPA)', 165, 'https://www.bksv.com/media/doc/BO0101.pdf#page=11'),
      mic('dpa-4006-original', '4006 (Original B&K / DPA)', 165, 'https://www.bksv.com/media/doc/BO0101.pdf#page=11'),
      mic('dpa-4006tl', '4006-TL', 165, 'https://www2.spsc.tugraz.at/add_material/audiotechnik/manuals/50_Mikrofone/DPA/dpa_4006_manual.pdf#page=15'),
      mic('dpa-4006a', '4006A', 170, 'https://cdn-docs.av-iq.com/dataSheet/4006A.pdf#page=2', 163, 'https://cdn-docs.av-iq.com/dataSheet/5006-11A.pdf#page=2'),
      mic('dpa-4006c', '4006C', 64, 'https://www.fullcompass.com/common/files/18574-DPA4006COmniMicrophoneDataSheet.pdf#page=2', 63),
      mic('dpa-4011a', '4011A', 170, 'https://www.la-bs.com/objetsmultimedia/33358/FR/4011A_DPA_dt.pdf#page=2', 158, 'https://www.dpamicrophones.com/document-portal/manual/product/13/variant/48/'),
      mic('dpa-4011c', '4011C', 64, 'https://cdn-docs.av-iq.com/dataSheet/4011C.pdf#page=2', 58, 'https://micarchive.com/mics/dpa-4011c/'),
      mic('dpa-4015a', '4015A', 170, 'https://dpa.cloud14.structpim.com/media/bdvemql1/4015.pdf#page=1'),
      mic('dpa-4015c', '4015C', 64, 'https://cdn-docs.av-iq.com/dataSheet/4015C.pdf#page=2', 60, 'https://www.soundhouse.co.jp/en/products/detail/item/163025/'),
      mic('dpa-4018a', '4018A', 170, 'https://www.talamas.com/sites/default/files/sales/DPA/application/pdf/ddicate-4018A-Supercardioid-Microphone-quick-guide.pdf#page=2'),
      mic('dpa-4018c', '4018C', 64, 'https://blskorea.com/DPA/?bmode=view&idx=1738106'),
      mic('dpa-4041sp', '4041-SP', 170, 'https://dpa.cloud14.structpim.com/media/23yescrm/4041-sp.pdf#page=2'),
    ],
  },
  {
    brand: 'Neumann',
    mics: [
      mic('neumann-km53', 'KM 53 (Vintage Omni)', 120, 'https://micindex.sonusmag.nl/en/models/neumann-km-53/'),
      mic('neumann-km83-binder', 'KM 83 (Binder Omni)', 100, 'https://audiogearspecs.com/gear/neumann-km-83/'),
      mic('neumann-km83i', 'KM 83 i (XLR Omni)', 110, 'https://www.notice-facile.com/en/manual/2261092/neumann%2Bkm-83-i'),
      mic('neumann-km130', 'KM 130 (Omni)', 92, 'https://www.neumann.com/en-us/products/historical/km-130/'),
      mic('neumann-km131', 'KM 131 (Omni)', 92, 'https://www.neumann.com/en-us/products/historical/km-131/'),
      mic('neumann-km183', 'KM 183', 107, neumann180, 80, 'https://www.neumann.com/en-de/products/microphones/km-183-series-180'),
      mic('neumann-km184', 'KM 184', 107, neumann180, 80),
      mic('neumann-km185', 'KM 185', 107, neumann180, 80, 'https://www.neumann.com/en-gb/products/microphones/km-185-series-180?variant=008526'),
      mic('neumann-m49v', 'M 49 V (Multi-Pattern)', 163, 'https://www.neumann.com/en-cn/products/microphones/m-49-v-set?variant=008686'),
      mic('neumann-m50c', 'M 50 c (Vintage Omni)', 163, 'https://mic-archive.netlify.app/mics/neumann-m-50/'),
      mic('neumann-m50v', 'M 50 V (Omni)', 163, 'https://www.neumann.com/en-gb/products/microphones/m-50-v/', 800),
      mic('neumann-m150-tube', 'M 150 Tube (Omni)', 165, 'https://www.neumann.com/en-at/products/microphones/m-150-tube', 800),
      mic('neumann-tlm50', 'TLM 50 (Omni)', 145, 'https://www.neumann.com/en-us/products/historical/tlm-50'),
      mic('neumann-m149-tube', 'M 149 Tube (Multi-Pattern)', 201, 'https://www.neumann.com/en-fi/products/microphones/m-149-v-set?variant=008399', 730),
      mic('neumann-tlm170r', 'TLM 170 R (Multi-Pattern)', 152, 'https://www.neumann.com/en-us/products/microphones/tlm-170-r/', 625),
      mic('neumann-u67', 'U 67 (Multi-Pattern)', 200, 'https://www.neumann.com/en-us/products/microphones/u-67-set/', 560),
      mic('neumann-u87ai', 'U 87 Ai (Multi-Pattern)', 200, 'https://www.neumann.com/en-us/products/microphones/u-87-ai?variant=008661', 500),
      mic('neumann-usm69i', 'USM 69 i', 293, 'https://www.neumann.com/en-us/products/microphones/usm-69-i/', 510),
    ],
  },
  {
    brand: 'Earthworks',
    mics: [
      mic('earthworks-qtc30', 'QTC30', 165, 'https://earthworksaudio.com/omni-microphones/qtc30/', 160),
      mic('earthworks-qtc40', 'QTC40', 229, 'https://earthworksaudio.com/omni-microphones/qtc40/', 225),
      mic('earthworks-tc20', 'TC20', 165, 'https://earthworksaudio.com/omni-microphones/tc20/', 160),
    ],
  },
  {
    brand: 'Austrian Audio',
    mics: [
      mic('austrian-audio-oc818', 'OC818 (Multi-Pattern)', 157, 'https://austrian.audio/product/oc818/', 360),
      mic('austrian-audio-oc-s10', 'OC-S10 (Multi-Pattern)', 205, 'https://austrian.audio/download/oc-s10-user-manual/oc-s10_manual_v1_en/?attachment_id=13754&download_file=1#page=5'),
    ],
  },
  {
    brand: 'Microtech Gefell',
    mics: [
      mic('microtech-gefell-m221', 'M 221 (Omni)', 170.4, 'https://www.microtechgefell.de/datei/257/M-221_7mtd8.pdf#page=4', 123),
    ],
  },
  {
    brand: 'Ohma World',
    mics: [
      mic('ohma-condenser', 'Ohma Condenser (Cardioid)', 190.5, 'https://www.guitarcenter.com/Ohma-World/Stripes-Condenser-Microphone-Black-Black-1500000435827.gc'),
      mic('ohma-ribbon', 'Ohma Ribbon (Figure-8)', 190.5, 'https://www.musiciansfriend.com/pro-audio/ohma-world-windows-ribbon-microphone'),
      mic('ohma-ohmie', 'Ohmie (Cardioid)', 157, 'https://ohmaworld.com/products/ohmie'),
    ],
  },
  {
    brand: 'AKG',
    mics: [
      mic('akg-c414xls', 'C414 XLS', 160, akg414Manual, 300),
      mic('akg-c414xlii', 'C414 XLII', 160, akg414Manual, 300),
    ],
  },
  {
    brand: 'Shure',
    mics: [
      mic('shure-ksm137', 'KSM137', 122, shurePencils, 100),
      mic('shure-ksm141', 'KSM141', 146, shurePencils, 156),
    ],
  },
  {
    brand: 'Audio-Technica',
    mics: [
      mic('audio-technica-at4050', 'AT4050', 188, 'https://docs.audio-technica.com/us/p52150_at4050_spec_sheet.pdf#page=2', 510),
    ],
  },
  {
    brand: 'RØDE',
    mics: [
      mic('rode-nt55', 'NT55', 145, 'https://rode.com/en-int/products/nt55', 100, 'https://edge.rode.com/pdf/products/80/NT55_ds_V01.pdf#page=2'),
    ],
  },
  {
    brand: 'Beyerdynamic',
    mics: [
      mic('beyerdynamic-mc930', 'MC 930', 128, 'https://europe.beyerdynamic.com/amfile/file/download/file/1730#page=5'),
    ],
  },
];
