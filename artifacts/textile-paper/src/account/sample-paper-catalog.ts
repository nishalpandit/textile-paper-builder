export type SamplePaperDesign = {
  slug: string;
  name: string;
  colors: readonly [string, string, string, string];
  yarns: readonly [string, string, string, string];
};

export const samplePaperDesigns: readonly SamplePaperDesign[] = [
  { slug: 'ruby-lotus', name: 'Ruby Lotus', colors: ['#f0265c', '#12c8cd', '#ffcf23', '#fff1d7'], yarns: ['RUBY PINK', 'TURQUOISE', 'SUN GOLD', 'CREAM'] },
  { slug: 'peacock-garden', name: 'Peacock Garden', colors: ['#1261ef', '#08b96c', '#ffcf23', '#15ccd5'], yarns: ['SAPPHIRE', 'EMERALD', 'SUN GOLD', 'AQUA'] },
  { slug: 'saffron-paisley', name: 'Saffron Paisley', colors: ['#ff7417', '#e91b97', '#ffdb31', '#215beb'], yarns: ['TANGERINE', 'MAGENTA', 'LEMON GOLD', 'COBALT'] },
  { slug: 'rose-damask', name: 'Rose Damask', colors: ['#ed2189', '#d52940', '#0ab777', '#ffd24a'], yarns: ['FUCHSIA', 'CRIMSON', 'EMERALD', 'GOLD'] },
  { slug: 'royal-medallion', name: 'Royal Medallion', colors: ['#235aee', '#ed3442', '#ffc92c', '#30d6df'], yarns: ['ROYAL BLUE', 'RUBY RED', 'BRIGHT GOLD', 'AQUA'] },
  { slug: 'emerald-vines', name: 'Emerald Vines', colors: ['#0eb66e', '#29d2a0', '#ffdc31', '#ff6a53'], yarns: ['EMERALD', 'JADE', 'GOLD', 'CORAL'] },
  { slug: 'violet-orchid', name: 'Violet Orchid', colors: ['#8d36e7', '#ef28ae', '#ffd34d', '#43d7dd'], yarns: ['VIOLET', 'HOT PINK', 'SUN GOLD', 'AQUA'] },
  { slug: 'coral-bouquet', name: 'Coral Bouquet', colors: ['#ff6654', '#ef343d', '#ff9b27', '#20c9be'], yarns: ['CORAL', 'SCARLET', 'MARIGOLD', 'TURQUOISE'] },
  { slug: 'turquoise-ogee', name: 'Turquoise Ogee', colors: ['#16c7d8', '#2859eb', '#f13b50', '#ffe27b'], yarns: ['TURQUOISE', 'ROYAL BLUE', 'SCARLET', 'PALE GOLD'] },
  { slug: 'golden-pomegranate', name: 'Golden Pomegranate', colors: ['#ffd425', '#ff8f18', '#eb3050', '#25bf66'], yarns: ['SUN YELLOW', 'ORANGE', 'CHERRY RED', 'LEAF GREEN'] },
  { slug: 'magenta-palmette', name: 'Magenta Palmette', colors: ['#e61d9d', '#ff4ba9', '#10cee9', '#ffd52c'], yarns: ['MAGENTA', 'FUCHSIA', 'CYAN', 'GOLD'] },
  { slug: 'spring-floral', name: 'Spring Floral', colors: ['#a5d72b', '#14c6cc', '#ee408f', '#ffcf2a'], yarns: ['LIME GREEN', 'TURQUOISE', 'RASPBERRY', 'SUN GOLD'] },
];
