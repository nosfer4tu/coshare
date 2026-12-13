// Japanese airline names by IATA code, for the screen only. Everything that compares data (own-site
// sellers, pair lookups, verified checks) keeps the data's own airline name.
const airlineNames = {
    AI: 'エア・インディア',
    BR: 'エバー航空',
    CI: 'チャイナエアライン',
    JL: 'JAL',
    NH: 'ANA',
    MM: 'ピーチ',
    CX: 'キャセイパシフィック航空',
    JX: 'スターラックス航空',
    AK: 'エアアジア',
    GK: 'ジェットスター・ジャパン',
    IT: 'タイガーエア台湾',
    CA: '中国国際航空',
    KE: '大韓航空',
    SQ: 'シンガポール航空',
    VN: 'ベトナム航空',
    OZ: 'アシアナ航空',
    TG: 'タイ国際航空',
    MU: '中国東方航空',
    MH: 'マレーシア航空',
    TK: 'ターキッシュ エアラインズ',
    VJ: 'ベトジェットエア',
};

// The name to show: in Japanese, the Japanese one for this code, else the name from the data. In
// any other language the name from the data (English), which is the only other one there is.
export function airlineDisplayName(code, dataName, lang = 'ja') {
    return lang === 'ja' && Object.hasOwn(airlineNames, code) ? airlineNames[code] : dataName;
}
