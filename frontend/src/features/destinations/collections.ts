import { Landmark, Mountain, Utensils, Waves } from 'lucide-react'

// Editorial collections reference API slugs. The API supplies all destination content.
export const featuredSlugs = ['ooty', 'madurai', 'mahabalipuram']

export const collections = [
  {
    id: 'hills',
    label: 'Hill stations',
    icon: Mountain,
    slugs: ['ooty', 'kodaikanal', 'yercaud'],
  },
  {
    id: 'heritage',
    label: 'Temples & heritage',
    icon: Landmark,
    slugs: ['madurai', 'thanjavur', 'kanchipuram', 'tiruchirappalli', 'palani', 'velankanni'],
  },
  {
    id: 'coast',
    label: 'Coast & beaches',
    icon: Waves,
    slugs: ['mahabalipuram', 'kanyakumari', 'rameswaram', 'chennai', 'velankanni', 'thoothukudi'],
  },
  {
    id: 'food',
    label: 'Local flavours',
    icon: Utensils,
    slugs: ['madurai', 'chennai', 'coimbatore', 'thoothukudi'],
  },
]

export const travelPrompts = [
  { slug: 'ooty', section: 'best-time', label: 'When should I visit the hills?' },
  { slug: 'thanjavur', section: 'temples_and_heritage', label: 'Where can I see Chola architecture?' },
  { slug: 'madurai', section: 'local_food', label: 'What should I try on a food trail?' },
]
