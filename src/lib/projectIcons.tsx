import {
  // Home & property
  Home, Sofa, Bed, Wrench, Hammer, Zap,
  // Outdoor & pest
  Leaf, TreePine, Flower2, Sprout, Sun, Bug,
  // Food & kitchen
  UtensilsCrossed, ShoppingCart, ShoppingBag, Flame, Coffee, ChefHat,
  // Pets
  PawPrint, Dog, Fish, Bird,
  // Health & fitness
  Dumbbell, Heart, Stethoscope, Pill, Bike, HeartPulse,
  // Travel & transport
  Plane, Car, Map, Tent, Mountain, Anchor, Train,
  // Finance
  CreditCard, PiggyBank, DollarSign,
  // Entertainment & learning
  Music, Tv, Camera, BookOpen, Gamepad2, Film,
  // Family & social
  Baby, Gift, PartyPopper, Users,
  // Creativity & crafts
  Paintbrush, Scissors, Palette, Pencil,
  // Organization & work
  Package, Clipboard, Archive, Briefcase, Laptop, Code,
  // Misc
  Star, Trophy, Lightbulb, Rocket,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface ProjectIconDef {
  name: string;
  icon: LucideIcon;
  label: string;
}

export const PROJECT_ICONS: ProjectIconDef[] = [
  // Home & property
  { name: 'Briefcase',       icon: Briefcase,       label: 'Work'        },
  { name: 'Home',            icon: Home,            label: 'Home'        },
  { name: 'Sofa',            icon: Sofa,            label: 'Living Room' },
  { name: 'Bed',             icon: Bed,             label: 'Bedroom'     },
  { name: 'Wrench',          icon: Wrench,          label: 'Repairs'     },
  { name: 'Hammer',          icon: Hammer,          label: 'Building'    },
  { name: 'Zap',             icon: Zap,             label: 'Electrical'  },
  // Outdoor & pest
  { name: 'Bug',             icon: Bug,             label: 'Pest Control'},
  { name: 'Leaf',            icon: Leaf,            label: 'Garden'      },
  { name: 'TreePine',        icon: TreePine,        label: 'Outdoors'    },
  { name: 'Flower2',         icon: Flower2,         label: 'Plants'      },
  { name: 'Sprout',          icon: Sprout,          label: 'Growing'     },
  { name: 'Sun',             icon: Sun,             label: 'Sunny'       },
  // Food & kitchen
  { name: 'UtensilsCrossed', icon: UtensilsCrossed, label: 'Cooking'     },
  { name: 'ChefHat',         icon: ChefHat,         label: 'Chef'        },
  { name: 'ShoppingCart',    icon: ShoppingCart,    label: 'Groceries'   },
  { name: 'ShoppingBag',     icon: ShoppingBag,     label: 'Shopping'    },
  { name: 'Flame',           icon: Flame,           label: 'BBQ'         },
  { name: 'Coffee',          icon: Coffee,          label: 'Coffee'      },
  // Pets
  { name: 'PawPrint',        icon: PawPrint,        label: 'Pet'         },
  { name: 'Dog',             icon: Dog,             label: 'Dog'         },
  { name: 'Fish',            icon: Fish,            label: 'Fish'        },
  { name: 'Bird',            icon: Bird,            label: 'Bird'        },
  // Health & fitness
  { name: 'Dumbbell',        icon: Dumbbell,        label: 'Fitness'     },
  { name: 'Heart',           icon: Heart,           label: 'Health'      },
  { name: 'HeartPulse',      icon: HeartPulse,      label: 'Vitals'      },
  { name: 'Stethoscope',     icon: Stethoscope,     label: 'Medical'     },
  { name: 'Pill',            icon: Pill,            label: 'Meds'        },
  { name: 'Bike',            icon: Bike,            label: 'Cycling'     },
  // Travel & transport
  { name: 'Plane',           icon: Plane,           label: 'Travel'      },
  { name: 'Car',             icon: Car,             label: 'Car'         },
  { name: 'Train',           icon: Train,           label: 'Train'       },
  { name: 'Map',             icon: Map,             label: 'Map'         },
  { name: 'Tent',            icon: Tent,            label: 'Camping'     },
  { name: 'Mountain',        icon: Mountain,        label: 'Hiking'      },
  { name: 'Anchor',          icon: Anchor,          label: 'Boating'     },
  // Finance
  { name: 'CreditCard',      icon: CreditCard,      label: 'Finance'     },
  { name: 'PiggyBank',       icon: PiggyBank,       label: 'Savings'     },
  { name: 'DollarSign',      icon: DollarSign,      label: 'Money'       },
  // Entertainment & learning
  { name: 'Music',           icon: Music,           label: 'Music'       },
  { name: 'Tv',              icon: Tv,              label: 'TV'          },
  { name: 'Film',            icon: Film,            label: 'Movies'      },
  { name: 'Camera',          icon: Camera,          label: 'Photos'      },
  { name: 'BookOpen',        icon: BookOpen,        label: 'Reading'     },
  { name: 'Gamepad2',        icon: Gamepad2,        label: 'Gaming'      },
  // Family & social
  { name: 'Baby',            icon: Baby,            label: 'Baby'        },
  { name: 'Users',           icon: Users,           label: 'Family'      },
  { name: 'Gift',            icon: Gift,            label: 'Gifts'       },
  { name: 'PartyPopper',     icon: PartyPopper,     label: 'Celebrate'   },
  // Creativity & crafts
  { name: 'Paintbrush',      icon: Paintbrush,      label: 'Painting'    },
  { name: 'Scissors',        icon: Scissors,        label: 'Crafts'      },
  { name: 'Palette',         icon: Palette,         label: 'Art'         },
  { name: 'Pencil',          icon: Pencil,          label: 'Writing'     },
  // Organization & work
  { name: 'Laptop',          icon: Laptop,          label: 'Laptop'      },
  { name: 'Code',            icon: Code,            label: 'Coding'      },
  { name: 'Package',         icon: Package,         label: 'Packages'    },
  { name: 'Clipboard',       icon: Clipboard,       label: 'Admin'       },
  { name: 'Archive',         icon: Archive,         label: 'Storage'     },
  // Misc
  { name: 'Star',            icon: Star,            label: 'Favorites'   },
  { name: 'Trophy',          icon: Trophy,          label: 'Goals'       },
  { name: 'Lightbulb',       icon: Lightbulb,       label: 'Ideas'       },
  { name: 'Rocket',          icon: Rocket,          label: 'Big Goals'   },
];

export const DEFAULT_PROJECT_ICON = 'Briefcase';
export const DEFAULT_PROJECT_COLOR = '#C25E27';

export const PROJECT_COLORS = [
  { value: '#C25E27', label: 'Rust'       },
  { value: '#D4A017', label: 'Yellow'     },
  { value: '#2D7D4F', label: 'Green'      },
  { value: '#60A5FA', label: 'Light Blue' },
  { value: '#2563EB', label: 'Blue'       },
  { value: '#A1AACF', label: 'Periwinkle' },
  { value: '#7A5C89', label: 'Plum'       },
  { value: '#C026A2', label: 'Pink'       },
  { value: '#DC2626', label: 'Red'        },
  { value: '#111827', label: 'Black'      },
];

export function getProjectIcon(name?: string): LucideIcon {
  return PROJECT_ICONS.find(i => i.name === name)?.icon ?? Briefcase;
}
