/**
 * Indian States & Union Territories -> Districts reference map.
 * Loaded locally for instant, offline cascading dropdowns with zero API latency.
 */
export const INDIA_STATES_DISTRICTS: Record<string, string[]> = {
  "Andhra Pradesh": [
    "Anantapur", "Chittoor", "East Godavari", "Guntur", "Kadapa", "Krishna",
    "Kurnool", "Nandyal", "Nellore", "Prakasam", "Srikakulam", "Sri Sathya Sai",
    "Tirupati", "Visakhapatnam", "Vizianagaram", "West Godavari",
  ],
  "Arunachal Pradesh": [
    "Changlang", "East Siang", "Itanagar", "Lohit", "Lower Subansiri",
    "Papum Pare", "Tawang", "West Kameng", "West Siang",
  ],
  "Assam": [
    "Barpeta", "Bongaigaon", "Cachar", "Darrang", "Dhubri", "Dibrugarh",
    "Goalpara", "Golaghat", "Guwahati", "Jorhat", "Kamrup", "Karimganj",
    "Lakhimpur", "Nagaon", "Sivasagar", "Sonitpur", "Tinsukia",
  ],
  "Bihar": [
    "Araria", "Aurangabad", "Banka", "Begusarai", "Bhagalpur", "Bhojpur",
    "Buxar", "Darbhanga", "East Champaran", "Gaya", "Gopalganj", "Jamui",
    "Katihar", "Khagaria", "Kishanganj", "Madhubani", "Munger", "Muzaffarpur",
    "Nalanda", "Nawada", "Patna", "Purnia", "Rohtas", "Saharsa", "Samastipur",
    "Saran", "Sitamarhi", "Siwan", "Vaishali", "West Champaran",
  ],
  "Chhattisgarh": [
    "Balod", "Baloda Bazar", "Bastar", "Bilaspur", "Dhamtari", "Durg",
    "Janjgir-Champa", "Kanker", "Korba", "Mahasamund", "Raigarh", "Raipur",
    "Rajnandgaon", "Surguja",
  ],
  "Goa": ["North Goa", "South Goa"],
  "Gujarat": [
    "Ahmedabad", "Amreli", "Anand", "Banaskantha", "Bharuch", "Bhavnagar",
    "Dahod", "Gandhinagar", "Jamnagar", "Junagadh", "Kheda", "Kutch",
    "Mehsana", "Morbi", "Navsari", "Patan", "Porbandar", "Rajkot",
    "Sabarkantha", "Surat", "Surendranagar", "Vadodara", "Valsad",
  ],
  "Haryana": [
    "Ambala", "Bhiwani", "Faridabad", "Fatehabad", "Gurugram", "Hisar",
    "Jhajjar", "Jind", "Kaithal", "Karnal", "Kurukshetra", "Mahendragarh",
    "Panipat", "Rewari", "Rohtak", "Sirsa", "Sonipat", "Yamunanagar",
  ],
  "Himachal Pradesh": [
    "Bilaspur", "Chamba", "Hamirpur", "Kangra", "Kullu", "Mandi",
    "Shimla", "Sirmaur", "Solan", "Una",
  ],
  "Jharkhand": [
    "Bokaro", "Deoghar", "Dhanbad", "Dumka", "East Singhbhum", "Garhwa",
    "Giridih", "Godda", "Gumla", "Hazaribagh", "Koderma", "Lohardaga",
    "Palamu", "Ramgarh", "Ranchi", "Sahibganj", "West Singhbhum",
  ],
  "Karnataka": [
    "Bagalkot", "Ballari", "Belagavi", "Bengaluru Rural", "Bengaluru Urban",
    "Bidar", "Chamarajanagar", "Chikkaballapur", "Chikkamagaluru", "Chitradurga",
    "Dakshina Kannada", "Davangere", "Dharwad", "Gadag", "Hassan", "Haveri",
    "Kalaburagi", "Kodagu", "Kolar", "Koppal", "Mandya", "Mysuru", "Raichur",
    "Ramanagara", "Shivamogga", "Tumakuru", "Udupi", "Vijayapura",
  ],
  "Kerala": [
    "Alappuzha", "Ernakulam", "Idukki", "Kannur", "Kasaragod", "Kollam",
    "Kottayam", "Kozhikode", "Malappuram", "Palakkad", "Pathanamthitta",
    "Thiruvananthapuram", "Thrissur", "Wayanad",
  ],
  "Madhya Pradesh": [
    "Bhopal", "Chhindwara", "Damoh", "Dewas", "Dhar", "Guna", "Gwalior",
    "Hoshangabad", "Indore", "Jabalpur", "Katni", "Khandwa", "Khargone",
    "Mandsaur", "Morena", "Neemuch", "Ratlam", "Rewa", "Sagar", "Satna",
    "Sehore", "Shivpuri", "Ujjain", "Vidisha",
  ],
  "Maharashtra": [
    "Ahmednagar", "Akola", "Amravati", "Aurangabad", "Beed", "Bhandara",
    "Buldhana", "Chandrapur", "Dhule", "Gadchiroli", "Jalgaon", "Jalna",
    "Kolhapur", "Latur", "Mumbai", "Nagpur", "Nanded", "Nashik", "Osmanabad",
    "Palghar", "Parbhani", "Pune", "Raigad", "Ratnagiri", "Sangli", "Satara",
    "Solapur", "Thane", "Wardha", "Washim", "Yavatmal",
  ],
  "Manipur": ["Bishnupur", "Churachandpur", "Imphal East", "Imphal West", "Senapati", "Thoubal"],
  "Meghalaya": ["East Garo Hills", "East Khasi Hills", "Ri Bhoi", "West Garo Hills", "West Jaintia Hills"],
  "Mizoram": ["Aizawl", "Champhai", "Kolasib", "Lunglei", "Serchhip"],
  "Nagaland": ["Dimapur", "Kohima", "Mokokchung", "Mon", "Phek", "Tuensang", "Wokha", "Zunheboto"],
  "Odisha": [
    "Angul", "Balasore", "Bargarh", "Bhadrak", "Bolangir", "Cuttack",
    "Dhenkanal", "Ganjam", "Jajpur", "Jharsuguda", "Kalahandi", "Kendrapara",
    "Keonjhar", "Khordha", "Koraput", "Mayurbhanj", "Puri", "Sambalpur", "Sundargarh",
  ],
  "Punjab": [
    "Amritsar", "Barnala", "Bathinda", "Faridkot", "Fatehgarh Sahib",
    "Fazilka", "Firozpur", "Gurdaspur", "Hoshiarpur", "Jalandhar", "Kapurthala",
    "Ludhiana", "Mansa", "Moga", "Mohali", "Muktsar", "Pathankot", "Patiala",
    "Rupnagar", "Sangrur", "Tarn Taran",
  ],
  "Rajasthan": [
    "Ajmer", "Alwar", "Banswara", "Baran", "Barmer", "Bharatpur", "Bhilwara",
    "Bikaner", "Bundi", "Chittorgarh", "Churu", "Dausa", "Dholpur", "Dungarpur",
    "Hanumangarh", "Jaipur", "Jaisalmer", "Jalore", "Jhalawar", "Jhunjhunu",
    "Jodhpur", "Karauli", "Kota", "Nagaur", "Pali", "Rajsamand", "Sawai Madhopur",
    "Sikar", "Sirohi", "Sri Ganganagar", "Tonk", "Udaipur",
  ],
  "Sikkim": ["East Sikkim", "North Sikkim", "South Sikkim", "West Sikkim"],
  "Tamil Nadu": [
    "Ariyalur", "Chengalpattu", "Chennai", "Coimbatore", "Cuddalore",
    "Dharmapuri", "Dindigul", "Erode", "Kanchipuram", "Kanyakumari", "Karur",
    "Krishnagiri", "Madurai", "Nagapattinam", "Namakkal", "Perambalur",
    "Pudukkottai", "Ramanathapuram", "Salem", "Sivaganga", "Thanjavur",
    "Theni", "Thoothukudi", "Tiruchirappalli", "Tirunelveli", "Tiruppur",
    "Tiruvallur", "Tiruvannamalai", "Vellore", "Viluppuram", "Virudhunagar",
  ],
  "Telangana": [
    "Adilabad", "Hyderabad", "Jagtial", "Karimnagar", "Khammam", "Mahabubnagar",
    "Mancherial", "Medak", "Nalgonda", "Nizamabad", "Rangareddy", "Sangareddy",
    "Siddipet", "Suryapet", "Warangal",
  ],
  "Tripura": ["Dhalai", "Gomati", "North Tripura", "South Tripura", "West Tripura"],
  "Uttar Pradesh": [
    "Agra", "Aligarh", "Amethi", "Amroha", "Ayodhya", "Azamgarh", "Bahraich",
    "Ballia", "Barabanki", "Bareilly", "Basti", "Bijnor", "Budaun", "Bulandshahr",
    "Deoria", "Etah", "Etawah", "Farrukhabad", "Fatehpur", "Firozabad",
    "Gautam Buddha Nagar", "Ghaziabad", "Ghazipur", "Gonda", "Gorakhpur",
    "Hardoi", "Hathras", "Jaunpur", "Jhansi", "Kannauj", "Kanpur", "Lakhimpur Kheri",
    "Lucknow", "Mathura", "Meerut", "Mirzapur", "Moradabad", "Muzaffarnagar",
    "Pilibhit", "Pratapgarh", "Prayagraj", "Raebareli", "Rampur", "Saharanpur",
    "Shahjahanpur", "Sitapur", "Sultanpur", "Unnao", "Varanasi",
  ],
  "Uttarakhand": [
    "Almora", "Chamoli", "Dehradun", "Haridwar", "Nainital", "Pauri Garhwal",
    "Pithoragarh", "Rudraprayag", "Tehri Garhwal", "Udham Singh Nagar", "Uttarkashi",
  ],
  "West Bengal": [
    "Alipurduar", "Bankura", "Birbhum", "Cooch Behar", "Darjeeling", "Hooghly",
    "Howrah", "Jalpaiguri", "Kolkata", "Malda", "Murshidabad", "Nadia",
    "North 24 Parganas", "Paschim Bardhaman", "Paschim Medinipur",
    "Purba Bardhaman", "Purba Medinipur", "Purulia", "South 24 Parganas",
  ],
  "Andaman and Nicobar Islands": ["Nicobar", "North and Middle Andaman", "South Andaman"],
  "Chandigarh": ["Chandigarh"],
  "Dadra and Nagar Haveli and Daman and Diu": ["Dadra and Nagar Haveli", "Daman", "Diu"],
  "Delhi": ["Central Delhi", "East Delhi", "New Delhi", "North Delhi", "South Delhi", "West Delhi"],
  "Jammu and Kashmir": [
    "Anantnag", "Baramulla", "Budgam", "Jammu", "Kathua", "Kupwara",
    "Pulwama", "Rajouri", "Samba", "Srinagar", "Udhampur",
  ],
  "Ladakh": ["Kargil", "Leh"],
  "Lakshadweep": ["Lakshadweep"],
  "Puducherry": ["Karaikal", "Mahe", "Puducherry", "Yanam"],
};

export const INDIAN_STATES = Object.keys(INDIA_STATES_DISTRICTS).sort();

export function getDistrictsForState(state: string): string[] {
  if (!state) return [];
  return INDIA_STATES_DISTRICTS[state] ?? [];
}

/**
 * Returns the current Indian cropping season based on month.
 */
export function getCurrentIndianSeason(date: Date = new Date()): 'Kharif' | 'Rabi' | 'Zaid' {
  const month = date.getMonth() + 1; // 1-12
  if (month >= 6 && month <= 10) return 'Kharif';
  if (month >= 3 && month <= 5) return 'Zaid';
  return 'Rabi';
}
