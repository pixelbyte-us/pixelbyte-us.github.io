const arrayTechniques = {
  Stereo: ['A/B Pair', 'XY', 'ORTF', 'DIN', 'NOS', 'Blumlein', 'Mid-Side'],
  'Orchestral Arrays': ['Decca Tree', 'OCT', 'OCT2', 'STAGG Array'],
  'Surround & Immersive': [
    'Double Mid-Side', 'ORTF Surround', 'ORTF-3D', 'OCT-3D', 'PCMA 3D',
    'Ambisonics', 'Hamasaki Square', 'Hamasaki Cube', '2L Cube', 'Fukada Tree',
  ],
  'Flanks & Fills': ['Flanks', 'Flank L', 'Flank R', 'Orchestra Fills', 'Other Main Array'],
};

export const catalogs = {
  main: {
    label: 'Main System',
    groups: arrayTechniques,
  },
  choir: {
    label: 'Choir',
    groups: {
      'Choir Microphones': [
        'Choir L', 'Choir R', 'Choir L/R', 'Choir Flank L', 'Choir Flank R',
        'Choir Center', 'Choir Soprano', 'Choir Alto', 'Choir Tenor', 'Choir Bass', 'Other Choir Mic',
      ],
    },
  },
  spot: {
    label: 'Spot Mic',
    groups: {
      Strings: ['Violin I', 'Violin II', 'Viola', 'Cello', 'Double Bass', 'Harp', 'Second Harp'],
      Woodwinds: [
        'Piccolo', 'Flute', 'Alto Flute', 'Bass Flute', 'Oboe', 'Oboe d’Amore', 'English Horn',
        'E-flat Clarinet', 'Clarinet', 'Bass Clarinet', 'Contrabass Clarinet', 'Basset Horn',
        'Bassoon', 'Contrabassoon', 'Saxophone', 'Soprano Saxophone', 'Alto Saxophone',
        'Tenor Saxophone', 'Baritone Saxophone',
      ],
      Brass: [
        'French Horn', 'Trumpet', 'Piccolo Trumpet', 'Cornet', 'Flugelhorn', 'Trombone',
        'Alto Trombone', 'Tenor Trombone', 'Bass Trombone', 'Euphonium', 'Wagner Tuba', 'Tuba',
      ],
      Percussion: [
        'Timpani', 'Snare Drum', 'Bass Drum', 'Tenor Drum', 'Tom-Toms', 'Cymbals',
        'Suspended Cymbal', 'Tam-Tam', 'Gong', 'Triangle', 'Tambourine', 'Castanets',
        'Woodblock', 'Claves', 'Maracas', 'Cowbell', 'Bongos', 'Congas', 'Drum Kit',
        'Xylophone', 'Glockenspiel', 'Vibraphone', 'Marimba', 'Crotales', 'Tubular Bells',
      ],
      'Keys & Soloists': [
        'Piano', 'Celesta', 'Organ', 'Harpsichord', 'Accordion', 'Guitar', 'Mandolin',
        'Solo Violin', 'Solo Cello', 'Soprano', 'Mezzo-Soprano', 'Alto', 'Countertenor',
        'Tenor', 'Baritone', 'Bass', 'Narrator', 'Other Instrument or Soloist',
      ],
    },
  },
};

export const secondaryCatalog = {
  label: 'Secondary Array',
  groups: { ...arrayTechniques, ...catalogs.choir.groups },
};

export const arrayCatalog = {
  label: 'Array',
  groups: { ...secondaryCatalog.groups, ...catalogs.spot.groups },
};

export function arrayTypeGroup(type) {
  return Object.keys(arrayCatalog.groups).find((group) => arrayCatalog.groups[group].includes(type));
}

export const methods = {
  direct: {
    label: 'Direct / Laser',
    fields: [['distance', 'Distance to Main System']],
  },
  heights: {
    label: 'Angular Measurement',
    fields: [
      ['horizontal', 'Horizontal Distance to Main System'],
      ['referenceHeight', 'Main System Stand Height'],
      ['pointHeight', 'Point Stand Height'],
    ],
    help: 'Measure the horizontal base distance and both mic heights from the same floor level.',
  },
  // Earlier methods remain readable for measurements already saved with them.
  angle: {
    label: 'Horizontal + Angle',
    fields: [['horizontal', 'Horizontal Distance'], ['angle', 'Elevation Angle']],
    help: 'Measure from horizontal, between −90° and 90°. Use a negative angle when the point is lower.',
  },
  standAngles: {
    label: 'Stand Heights + Angles',
    fields: [
      ['referenceHeight', 'Reference Stand Height'], ['pointHeight', 'Point Stand Height'],
      ['horizontalAngle', 'Angle from Horizontal'], ['verticalAngle', 'Angle from Vertical'],
    ],
    help: 'Measure both mic heights from the same level. Enter either angle from the mic-to-mic line, or both if available.',
  },
};
