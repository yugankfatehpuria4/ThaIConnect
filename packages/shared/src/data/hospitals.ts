import { calculateDistance, estimateTransitTimeMinutes } from '../logic/distance';

export interface Hospital {
  id: string;
  name: string;
  category: 'Apex / Government' | 'Specialized Thalassemia Center' | 'Multi-Speciality';
  lat: number;
  lng: number;
  city: string;
  state: string;
  address: string;
  emergencyPhone: string;
  hasBloodBank: boolean;
}

export interface NearbyHospital extends Hospital {
  distanceKm: number;
  estimatedMinutes: number;
}

export const HOSPITALS: Hospital[] = [
  // Delhi NCR Region
  {
    id: 'aiims-delhi',
    name: 'AIIMS New Delhi',
    category: 'Apex / Government',
    lat: 28.5672,
    lng: 77.2100,
    city: 'New Delhi',
    state: 'Delhi',
    address: 'Ansari Nagar, Sri Aurobindo Marg, New Delhi',
    emergencyPhone: '+91-11-26588500',
    hasBloodBank: true,
  },
  {
    id: 'safdarjung-delhi',
    name: 'Safdarjung Hospital & VMMC',
    category: 'Apex / Government',
    lat: 28.5684,
    lng: 77.2072,
    city: 'New Delhi',
    state: 'Delhi',
    address: 'Ring Road, Opposite AIIMS, New Delhi',
    emergencyPhone: '+91-11-26165060',
    hasBloodBank: true,
  },
  {
    id: 'max-saket',
    name: 'Max Super Speciality Hospital, Saket',
    category: 'Multi-Speciality',
    lat: 28.5283,
    lng: 77.2117,
    city: 'New Delhi',
    state: 'Delhi',
    address: '1, 2 Press Enclave Marg, Saket, New Delhi',
    emergencyPhone: '+91-11-26515050',
    hasBloodBank: true,
  },
  {
    id: 'ganga-ram-delhi',
    name: 'Sir Ganga Ram Hospital',
    category: 'Specialized Thalassemia Center',
    lat: 28.6389,
    lng: 77.1894,
    city: 'New Delhi',
    state: 'Delhi',
    address: 'Rajinder Nagar, New Delhi',
    emergencyPhone: '+91-11-25750000',
    hasBloodBank: true,
  },
  {
    id: 'apollo-delhi',
    name: 'Indraprastha Apollo Hospital',
    category: 'Multi-Speciality',
    lat: 28.5402,
    lng: 77.2832,
    city: 'New Delhi',
    state: 'Delhi',
    address: 'Delhi-Mathura Road, Sarita Vihar, New Delhi',
    emergencyPhone: '+91-11-26925858',
    hasBloodBank: true,
  },
  {
    id: 'rml-delhi',
    name: 'Dr. Ram Manohar Lohia Hospital (RML)',
    category: 'Apex / Government',
    lat: 28.6256,
    lng: 77.2016,
    city: 'New Delhi',
    state: 'Delhi',
    address: 'Baba Kharak Singh Marg, Connaught Place, New Delhi',
    emergencyPhone: '+91-11-23365525',
    hasBloodBank: true,
  },
  {
    id: 'lnjp-delhi',
    name: 'Lok Nayak Hospital (LNJP / MAMC)',
    category: 'Apex / Government',
    lat: 28.6366,
    lng: 77.2404,
    city: 'New Delhi',
    state: 'Delhi',
    address: 'Jawaharlal Nehru Marg, Delhi Gate, New Delhi',
    emergencyPhone: '+91-11-23236000',
    hasBloodBank: true,
  },
  {
    id: 'fortis-gurugram',
    name: 'Fortis Memorial Research Institute (FMRI)',
    category: 'Multi-Speciality',
    lat: 28.4595,
    lng: 77.0725,
    city: 'Gurugram',
    state: 'Haryana',
    address: 'Sector 44, Opposite HUDA City Centre, Gurugram',
    emergencyPhone: '+91-124-4962200',
    hasBloodBank: true,
  },
  {
    id: 'medanta-gurugram',
    name: 'Medanta - The Medicity',
    category: 'Multi-Speciality',
    lat: 28.4398,
    lng: 77.0425,
    city: 'Gurugram',
    state: 'Haryana',
    address: 'CH Bakhtawar Singh Road, Sector 38, Gurugram',
    emergencyPhone: '+91-124-4141414',
    hasBloodBank: true,
  },
  {
    id: 'holy-family-delhi',
    name: 'Holy Family Hospital',
    category: 'Multi-Speciality',
    lat: 28.5612,
    lng: 77.2736,
    city: 'New Delhi',
    state: 'Delhi',
    address: 'Okhla Road, Jamia Nagar, New Delhi',
    emergencyPhone: '+91-11-26845201',
    hasBloodBank: true,
  },
  {
    id: 'blk-delhi',
    name: 'BLK-Max Super Speciality Hospital',
    category: 'Specialized Thalassemia Center',
    lat: 28.6441,
    lng: 77.1802,
    city: 'New Delhi',
    state: 'Delhi',
    address: 'Pusa Road, Karol Bagh, New Delhi',
    emergencyPhone: '+91-11-30403040',
    hasBloodBank: true,
  },
  {
    id: 'gtb-delhi',
    name: 'Guru Teg Bahadur Hospital (GTB)',
    category: 'Apex / Government',
    lat: 28.6833,
    lng: 77.3111,
    city: 'Delhi',
    state: 'Delhi',
    address: 'Dilshad Garden, Shahdara, Delhi',
    emergencyPhone: '+91-11-22586262',
    hasBloodBank: true,
  },

  // Mumbai Region
  {
    id: 'tata-memorial-mumbai',
    name: 'Tata Memorial Hospital',
    category: 'Apex / Government',
    lat: 19.0048,
    lng: 72.8432,
    city: 'Mumbai',
    state: 'Maharashtra',
    address: 'Dr. E Borges Road, Parel, Mumbai',
    emergencyPhone: '+91-22-24177000',
    hasBloodBank: true,
  },
  {
    id: 'kem-mumbai',
    name: 'KEM Hospital & Seth GS Medical College',
    category: 'Apex / Government',
    lat: 19.0028,
    lng: 72.8428,
    city: 'Mumbai',
    state: 'Maharashtra',
    address: 'Acharya Donde Marg, Parel, Mumbai',
    emergencyPhone: '+91-22-24107000',
    hasBloodBank: true,
  },
  {
    id: 'lilavati-mumbai',
    name: 'Lilavati Hospital & Research Centre',
    category: 'Multi-Speciality',
    lat: 19.0514,
    lng: 72.8291,
    city: 'Mumbai',
    state: 'Maharashtra',
    address: 'A-791, Bandra Reclamation, Bandra West, Mumbai',
    emergencyPhone: '+91-22-26751000',
    hasBloodBank: true,
  },
  {
    id: 'kokilaben-mumbai',
    name: 'Kokilaben Dhirubhai Ambani Hospital',
    category: 'Multi-Speciality',
    lat: 19.1311,
    lng: 72.8252,
    city: 'Mumbai',
    state: 'Maharashtra',
    address: 'Rao Saheb Achutrao Patwardhan Marg, Four Bungalows, Andheri West, Mumbai',
    emergencyPhone: '+91-22-42696969',
    hasBloodBank: true,
  },

  // Bangalore Region
  {
    id: 'narayana-health-bangalore',
    name: 'Narayana Health City',
    category: 'Specialized Thalassemia Center',
    lat: 12.8228,
    lng: 77.6917,
    city: 'Bengaluru',
    state: 'Karnataka',
    address: '258/A, Bommasandra Industrial Area, Anekal Taluk, Bengaluru',
    emergencyPhone: '+91-80-71222222',
    hasBloodBank: true,
  },
  {
    id: 'manipal-bangalore',
    name: 'Manipal Hospital, Old Airport Road',
    category: 'Multi-Speciality',
    lat: 12.9587,
    lng: 77.6483,
    city: 'Bengaluru',
    state: 'Karnataka',
    address: '98, HAL Old Airport Rd, Kodihalli, Bengaluru',
    emergencyPhone: '+91-80-25024444',
    hasBloodBank: true,
  },

  // Chennai & Vellore Region
  {
    id: 'cmc-vellore',
    name: 'Christian Medical College (CMC Vellore)',
    category: 'Apex / Government',
    lat: 12.9249,
    lng: 79.1352,
    city: 'Vellore',
    state: 'Tamil Nadu',
    address: 'Ida Scudder Road, Vellore',
    emergencyPhone: '+91-416-2281000',
    hasBloodBank: true,
  },
  {
    id: 'apollo-chennai',
    name: 'Apollo Hospitals, Greams Road',
    category: 'Multi-Speciality',
    lat: 13.0583,
    lng: 80.2520,
    city: 'Chennai',
    state: 'Tamil Nadu',
    address: '21 Greams Lane, Off Greams Road, Thousand Lights, Chennai',
    emergencyPhone: '+91-44-28290200',
    hasBloodBank: true,
  },
  {
    id: 'rgggh-chennai',
    name: 'Rajiv Gandhi Govt General Hospital',
    category: 'Apex / Government',
    lat: 13.0827,
    lng: 80.2785,
    city: 'Chennai',
    state: 'Tamil Nadu',
    address: 'EVR Periyar Salai, Park Town, Chennai',
    emergencyPhone: '+91-44-25305000',
    hasBloodBank: true,
  },

  // Chandigarh & North
  {
    id: 'pgimer-chandigarh',
    name: 'PGIMER Chandigarh',
    category: 'Apex / Government',
    lat: 30.7645,
    lng: 76.7766,
    city: 'Chandigarh',
    state: 'Punjab/UT',
    address: 'Sector 12, Chandigarh',
    emergencyPhone: '+91-172-2746018',
    hasBloodBank: true,
  },

  // Kolkata & East
  {
    id: 'sskm-kolkata',
    name: 'SSKM Hospital & IPGMER',
    category: 'Apex / Government',
    lat: 22.5392,
    lng: 88.3431,
    city: 'Kolkata',
    state: 'West Bengal',
    address: '244 AJC Bose Road, Bhowanipore, Kolkata',
    emergencyPhone: '+91-33-22231589',
    hasBloodBank: true,
  },

  // Hyderabad & South Central
  {
    id: 'nims-hyderabad',
    name: "Nizam's Institute of Medical Sciences (NIMS)",
    category: 'Apex / Government',
    lat: 17.4217,
    lng: 78.4527,
    city: 'Hyderabad',
    state: 'Telangana',
    address: 'Punjagutta, Hyderabad',
    emergencyPhone: '+91-40-23489000',
    hasBloodBank: true,
  },

  // Jaipur & West
  {
    id: 'sms-jaipur',
    name: 'SMS Hospital (Sawai Man Singh)',
    category: 'Apex / Government',
    lat: 26.8973,
    lng: 75.8184,
    city: 'Jaipur',
    state: 'Rajasthan',
    address: 'Jawahar Lal Nehru Marg, Ashok Nagar, Jaipur',
    emergencyPhone: '+91-141-2560291',
    hasBloodBank: true,
  },
];

/**
 * Returns nearby hospitals sorted by reach-out distance from the given coordinates.
 */
export function getNearbyHospitals(
  userLat: number,
  userLng: number,
  limit: number = 6
): NearbyHospital[] {
  const scored = HOSPITALS.map((hospital) => {
    const distanceKm = calculateDistance(userLat, userLng, hospital.lat, hospital.lng);
    const estimatedMinutes = estimateTransitTimeMinutes(distanceKm);
    return {
      ...hospital,
      distanceKm: Math.round(distanceKm * 10) / 10,
      estimatedMinutes,
    };
  });

  scored.sort((a, b) => a.distanceKm - b.distanceKm);
  return scored.slice(0, limit);
}
