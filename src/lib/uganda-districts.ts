// Uganda's 135 districts plus Kampala, from the regional tables on
// Wikipedia's "Districts of Uganda" (as of 1 July 2020, fetched 2026-09-18).
// The ten cities created in 2020 are not listed on their own: a creator in
// Gulu City picks Gulu. Spellings follow that page.
export const UGANDA_DISTRICTS: readonly string[] = [
  "Abim", "Adjumani", "Agago", "Alebtong", "Amolatar", "Amudat",
  "Amuria", "Amuru", "Apac", "Arua", "Budaka", "Bududa", "Bugiri",
  "Bugweri", "Buhweju", "Buikwe", "Bukedea", "Bukomansimbi", "Bukwo",
  "Bulambuli", "Buliisa", "Bundibugyo", "Bunyangabu", "Bushenyi",
  "Busia", "Butaleja", "Butambala", "Butebo", "Buvuma", "Buyende",
  "Dokolo", "Gomba", "Gulu", "Hoima", "Ibanda", "Iganga", "Isingiro",
  "Jinja", "Kaabong", "Kabale", "Kabarole", "Kaberamaido", "Kagadi",
  "Kakumiro", "Kalaki", "Kalangala", "Kaliro", "Kalungu", "Kampala",
  "Kamuli", "Kamwenge", "Kanungu", "Kapchorwa", "Kapelebyong", "Karenga",
  "Kasanda", "Kasese", "Katakwi", "Kayunga", "Kazo", "Kibaale", "Kiboga",
  "Kibuku", "Kikuube", "Kiruhura", "Kiryandongo", "Kisoro", "Kitagwenda",
  "Kitgum", "Koboko", "Kole", "Kotido", "Kumi", "Kwania", "Kween",
  "Kyankwanzi", "Kyegegwa", "Kyenjojo", "Kyotera", "Lamwo", "Lira",
  "Luuka", "Luweero", "Lwengo", "Lyantonde", "Madi-Okollo", "Manafwa",
  "Maracha", "Masaka", "Masindi", "Mayuge", "Mbale", "Mbarara",
  "Mitooma", "Mityana", "Moroto", "Moyo", "Mpigi", "Mubende", "Mukono",
  "Nabilatuk", "Nakapiripirit", "Nakaseke", "Nakasongola", "Namayingo",
  "Namisindwa", "Namutumba", "Napak", "Nebbi", "Ngora", "Ntoroko",
  "Ntungamo", "Nwoya", "Obongi", "Omoro", "Otuke", "Oyam", "Pader",
  "Pakwach", "Pallisa", "Rakai", "Rubanda", "Rubirizi", "Rukiga",
  "Rukungiri", "Rwampara", "Sembabule", "Serere", "Sheema", "Sironko",
  "Soroti", "Terego", "Tororo", "Wakiso", "Yumbe", "Zombo",
];

const DISTRICT_SET = new Set(UGANDA_DISTRICTS);

export function isUgandaDistrict(value: string): boolean {
  return DISTRICT_SET.has(value);
}
