interface RegionHero {
  slug: string
  caption: string
  desktopPosition?: string
  mobilePosition?: string
}

export const regionHeroes: Partial<Record<string, RegionHero>> = {
  'andhra-pradesh': { slug: 'visakhapatnam', caption: 'Visakhapatnam coastline' },
  'arunachal-pradesh': { slug: 'tawang', caption: 'Tawang Monastery' },
  assam: { slug: 'kaziranga', caption: 'Kaziranga National Park', mobilePosition: '12% center' },
  bihar: { slug: 'bodh-gaya', caption: 'Mahabodhi Temple, Bodh Gaya' },
  chhattisgarh: { slug: 'chitrakote-falls', caption: 'Chitrakote Falls' },
  goa: { slug: 'old-goa', caption: 'Basilica of Bom Jesus, Old Goa' },
  gujarat: { slug: 'ahmedabad', caption: 'Sabarmati Riverfront, Ahmedabad' },
  haryana: { slug: 'kurukshetra', caption: 'Brahma Sarovar, Kurukshetra' },
  'himachal-pradesh': { slug: 'shimla', caption: 'The Ridge, Shimla', mobilePosition: '68% center' },
  jharkhand: { slug: 'ranchi', caption: 'Hundru Falls, near Ranchi' },
  karnataka: { slug: 'hampi', caption: 'Hampi, Karnataka' },
  kerala: { slug: 'munnar', caption: 'Munnar, Kerala' },
  'madhya-pradesh': { slug: 'khajuraho', caption: 'Khajuraho temples' },
  maharashtra: { slug: 'mumbai', caption: 'Gateway of India, Mumbai' },
  manipur: { slug: 'imphal', caption: 'Kangla Fort, Imphal' },
  meghalaya: { slug: 'shillong', caption: 'Umiam Lake, near Shillong' },
  mizoram: { slug: 'aizawl', caption: 'Aizawl, Mizoram' },
  nagaland: { slug: 'kohima', caption: 'Kohima, Nagaland' },
  odisha: { slug: 'bhubaneswar', caption: 'Lingaraja Temple, Bhubaneswar' },
  punjab: { slug: 'amritsar', caption: 'Golden Temple, Amritsar' },
  rajasthan: { slug: 'jaipur', caption: 'Amber Fort, Jaipur' },
  sikkim: { slug: 'gangtok', caption: 'Gangtok, Sikkim' },
  'tamil-nadu': { slug: 'valparai', caption: 'Valparai, Western Ghats' },
  telangana: { slug: 'hyderabad', caption: 'Charminar, Hyderabad' },
  tripura: { slug: 'agartala', caption: 'Ujjayanta Palace, Agartala' },
  'uttar-pradesh': { slug: 'agra', caption: 'Taj Mahal, Agra', desktopPosition: 'center 22%' },
  uttarakhand: { slug: 'rishikesh', caption: 'Rishikesh, Uttarakhand' },
  'west-bengal': { slug: 'kolkata', caption: 'Victoria Memorial, Kolkata' },
  'andaman-and-nicobar-islands': { slug: 'sri-vijaya-puram', caption: 'South Point, Sri Vijaya Puram' },
  chandigarh: { slug: 'chandigarh', caption: 'Sukhna Lake, Chandigarh' },
  'dadra-and-nagar-haveli-and-daman-and-diu': { slug: 'diu', caption: 'Diu Fort', mobilePosition: '36% center' },
  delhi: { slug: 'new-delhi', caption: 'India Gate, New Delhi' },
  'jammu-and-kashmir': { slug: 'srinagar', caption: 'Dal Lake, Srinagar' },
  ladakh: { slug: 'leh', caption: 'Shanti Stupa, Leh' },
  lakshadweep: { slug: 'kavaratti', caption: 'Kavaratti, Lakshadweep' },
  puducherry: { slug: 'puducherry', caption: 'Rock Beach, Puducherry' },
}
