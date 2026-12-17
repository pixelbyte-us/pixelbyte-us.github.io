const canare = 'https://www.canare.com/analogaudiocable';
const mogamiBalanced = 'https://www.mogamicable.com/category/bulk/microphone/quality_balanced/';
const mogamiQuad = 'https://mogamicable.com/category/bulk/microphone/quad/';

export const DEFAULT_CABLE = 'canare-l2t2s';

export const cableGroups = [
  { brand: 'Canare', models: [
    { id: DEFAULT_CABLE, name: 'L-2T2S', gramsPerMeter: 46, source: canare },
    { id: 'canare-l2e5', name: 'L-2E5', gramsPerMeter: 30, source: canare },
    { id: 'canare-l4e6s', name: 'L-4E6S Star Quad', gramsPerMeter: 48, source: canare },
    { id: 'canare-l4e5c', name: 'L-4E5C Mini Star Quad', gramsPerMeter: 34, source: canare },
  ] },
  { brand: 'Mogami', models: [
    { id: 'mogami-w2549', name: 'W2549', gramsPerMeter: 55, source: mogamiBalanced },
    { id: 'mogami-w2791', name: 'W2791 Broadcast', gramsPerMeter: 45, source: mogamiBalanced },
    { id: 'mogami-w2534', name: 'W2534 Neglex Quad', gramsPerMeter: 55, source: mogamiQuad },
    { id: 'mogami-w2893', name: 'W2893 Mini Quad', gramsPerMeter: 37.5, source: mogamiQuad },
  ] },
  { brand: 'Redco', models: [
    // Approximate the full-size cable from the Canare L-2T2S, scaled by the jacket cross-sectional area.
    { id: 'redco-lo-z1', name: 'LO-Z1', gramsPerMeter: 44, estimated: true,
      source: 'https://www.redco.com/Redco-LO-Z1-Mic-Line-Cable-with-Spiral-Shield.html' },
    // The published jacket and insulation dimensions give about 10 g/m of polymer.
    // The conductors, drain wire, and a nominal spiral shield add about 6 g/m of copper.
    { id: 'redco-tgs-01', name: 'TGS-01 Low Profile', gramsPerMeter: 16, estimated: true,
      source: 'https://www.redco.com/files/TGS-1%20SPECS.pdf' },
  ] },
  { brand: 'Belden', models: [
    { id: 'belden-8412', name: '8412', gramsPerMeter: 65.5, source: 'https://catalog.belden.com/techdata/EN/8412_techdata.pdf' },
  ] },
  { brand: 'Gotham', models: [
    { id: 'gotham-10701', name: 'GAC-3 (10701)', gramsPerMeter: 42, source: 'https://gothamcable.com/en/gothamcables/3conductormicrophone/10701gac3' },
  ] },
];

export const cablePresets = new Map(cableGroups.flatMap(({ brand, models }) =>
  models.map((model) => [model.id, { ...model, brand }])));
