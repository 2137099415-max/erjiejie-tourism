import type { Place } from './types';

/** 本地地名库：省 / 市 / 景区，坐标 WGS-84 */
export const PLACES: Array<{ n: string; lat: number; lon: number; t: string }> = [
  // 直辖市与省会
  { n: '北京', lat: 39.9042, lon: 116.4074, t: 'province' },
  { n: '上海', lat: 31.2304, lon: 121.4737, t: 'province' },
  { n: '天津', lat: 39.1252, lon: 117.1901, t: 'province' },
  { n: '重庆', lat: 29.5630, lon: 106.5516, t: 'province' },
  { n: '广州', lat: 23.1291, lon: 113.2644, t: 'city' },
  { n: '深圳', lat: 22.5431, lon: 114.0579, t: 'city' },
  { n: '杭州', lat: 30.2741, lon: 120.1551, t: 'city' },
  { n: '南京', lat: 32.0603, lon: 118.7969, t: 'city' },
  { n: '苏州', lat: 31.2989, lon: 120.5853, t: 'city' },
  { n: '成都', lat: 30.5728, lon: 104.0668, t: 'city' },
  { n: '武汉', lat: 30.5928, lon: 114.3055, t: 'city' },
  { n: '西安', lat: 34.3416, lon: 108.9398, t: 'city' },
  { n: '长沙', lat: 28.2282, lon: 112.9388, t: 'city' },
  { n: '郑州', lat: 34.7466, lon: 113.6254, t: 'city' },
  { n: '济南', lat: 36.6512, lon: 117.1201, t: 'city' },
  { n: '青岛', lat: 36.0671, lon: 120.3826, t: 'city' },
  { n: '沈阳', lat: 41.8057, lon: 123.4315, t: 'city' },
  { n: '大连', lat: 38.9140, lon: 121.6147, t: 'city' },
  { n: '哈尔滨', lat: 45.8038, lon: 126.5340, t: 'city' },
  { n: '长春', lat: 43.8171, lon: 125.3235, t: 'city' },
  { n: '石家庄', lat: 38.0428, lon: 114.5149, t: 'city' },
  { n: '太原', lat: 37.8706, lon: 112.5489, t: 'city' },
  { n: '合肥', lat: 31.8206, lon: 117.2272, t: 'city' },
  { n: '福州', lat: 26.0745, lon: 119.2965, t: 'city' },
  { n: '厦门', lat: 24.4798, lon: 118.0894, t: 'city' },
  { n: '南昌', lat: 28.6820, lon: 115.8579, t: 'city' },
  { n: '南宁', lat: 22.8170, lon: 108.3665, t: 'city' },
  { n: '桂林', lat: 25.2736, lon: 110.2900, t: 'city' },
  { n: '海口', lat: 20.0444, lon: 110.1999, t: 'city' },
  { n: '三亚', lat: 18.2528, lon: 109.5119, t: 'city' },
  { n: '贵阳', lat: 26.6470, lon: 106.6302, t: 'city' },
  { n: '昆明', lat: 25.0389, lon: 102.7183, t: 'city' },
  { n: '大理', lat: 25.6065, lon: 100.2676, t: 'city' },
  { n: '丽江', lat: 26.8721, lon: 100.2299, t: 'city' },
  { n: '拉萨', lat: 29.6520, lon: 91.1721, t: 'city' },
  { n: '西宁', lat: 36.6171, lon: 101.7782, t: 'city' },
  { n: '兰州', lat: 36.0611, lon: 103.8343, t: 'city' },
  { n: '银川', lat: 38.4872, lon: 106.2309, t: 'city' },
  { n: '乌鲁木齐', lat: 43.8256, lon: 87.6168, t: 'city' },
  { n: '呼和浩特', lat: 40.8424, lon: 111.7490, t: 'city' },
  { n: '宁波', lat: 29.8683, lon: 121.5440, t: 'city' },
  { n: '无锡', lat: 31.4912, lon: 120.3119, t: 'city' },
  { n: '常州', lat: 31.8112, lon: 119.9740, t: 'city' },
  { n: '扬州', lat: 32.3942, lon: 119.4129, t: 'city' },
  { n: '温州', lat: 27.9938, lon: 120.6994, t: 'city' },
  { n: '绍兴', lat: 30.0303, lon: 120.5802, t: 'city' },
  { n: '嘉兴', lat: 30.7522, lon: 120.7500, t: 'city' },
  { n: '湖州', lat: 30.8703, lon: 120.0933, t: 'city' },
  { n: '舟山', lat: 29.9853, lon: 122.2072, t: 'city' },
  { n: '珠海', lat: 22.2707, lon: 113.5767, t: 'city' },
  { n: '佛山', lat: 23.0218, lon: 113.1219, t: 'city' },
  { n: '东莞', lat: 23.0207, lon: 113.7518, t: 'city' },
  { n: '汕头', lat: 23.3540, lon: 116.6820, t: 'city' },
  { n: '泉州', lat: 24.8741, lon: 118.6757, t: 'city' },
  { n: '烟台', lat: 37.4638, lon: 121.4479, t: 'city' },
  { n: '威海', lat: 37.5128, lon: 122.1204, t: 'city' },
  { n: '洛阳', lat: 34.6197, lon: 112.4540, t: 'city' },
  { n: '开封', lat: 34.7972, lon: 114.3076, t: 'city' },
  { n: '张家界', lat: 29.1274, lon: 110.4792, t: 'city' },
  { n: '黄山', lat: 29.7147, lon: 118.3376, t: 'city' },
  { n: '宜昌', lat: 30.6919, lon: 111.2865, t: 'city' },
  { n: '襄阳', lat: 32.0090, lon: 112.1220, t: 'city' },
  { n: '遵义', lat: 27.7256, lon: 106.9272, t: 'city' },
  { n: '北海', lat: 21.4733, lon: 109.1199, t: 'city' },
  { n: '敦煌', lat: 40.1421, lon: 94.6619, t: 'city' },
  { n: '秦皇岛', lat: 39.9354, lon: 119.5998, t: 'city' },
  { n: '承德', lat: 40.9515, lon: 117.9634, t: 'city' },
  { n: '大同', lat: 40.0768, lon: 113.3001, t: 'city' },
  { n: '延边', lat: 42.9048, lon: 129.5091, t: 'city' },
  { n: '伊犁', lat: 43.9169, lon: 81.3241, t: 'city' },
  { n: '喀什', lat: 39.4704, lon: 75.9898, t: 'city' },
  { n: '呼伦贝尔', lat: 49.2116, lon: 119.7657, t: 'city' },
  { n: '西双版纳', lat: 22.0017, lon: 100.7977, t: 'city' },
  { n: '香格里拉', lat: 27.8268, lon: 99.7068, t: 'city' },

  // 景区
  { n: '西湖', lat: 30.2420, lon: 120.1500, t: 'scenic' },
  { n: '故宫', lat: 39.9180, lon: 116.3970, t: 'scenic' },
  { n: '长城', lat: 40.4319, lon: 116.5700, t: 'scenic' },
  { n: '颐和园', lat: 39.9996, lon: 116.2752, t: 'scenic' },
  { n: '天坛', lat: 39.8822, lon: 116.4066, t: 'scenic' },
  { n: '环球影城', lat: 39.8554, lon: 116.6748, t: 'scenic' },
  { n: '外滩', lat: 31.2400, lon: 121.4900, t: 'scenic' },
  { n: '迪士尼', lat: 31.1443, lon: 121.6570, t: 'scenic' },
  { n: '田子坊', lat: 31.2079, lon: 121.4686, t: 'scenic' },
  { n: '豫园', lat: 31.2270, lon: 121.4920, t: 'scenic' },
  { n: '宽窄巷子', lat: 30.6677, lon: 104.0479, t: 'scenic' },
  { n: '锦里', lat: 30.6480, lon: 104.0480, t: 'scenic' },
  { n: '大熊猫繁育研究基地', lat: 30.7333, lon: 104.1500, t: 'scenic' },
  { n: '武侯祠', lat: 30.6480, lon: 104.0430, t: 'scenic' },
  { n: '杜甫草堂', lat: 30.6600, lon: 104.0280, t: 'scenic' },
  { n: '都江堰', lat: 30.9992, lon: 103.6187, t: 'scenic' },
  { n: '青城山', lat: 30.9008, lon: 103.5706, t: 'scenic' },
  { n: '洪崖洞', lat: 29.5638, lon: 106.5764, t: 'scenic' },
  { n: '磁器口', lat: 29.5789, lon: 106.4497, t: 'scenic' },
  { n: '解放碑', lat: 29.5570, lon: 106.5770, t: 'scenic' },
  { n: '兵马俑', lat: 34.3841, lon: 109.2785, t: 'scenic' },
  { n: '大雁塔', lat: 34.2197, lon: 108.9594, t: 'scenic' },
  { n: '华清池', lat: 34.3665, lon: 109.2092, t: 'scenic' },
  { n: '华山', lat: 34.4822, lon: 110.0876, t: 'scenic' },
  { n: '鼓浪屿', lat: 24.4472, lon: 118.0673, t: 'scenic' },
  { n: '乌镇', lat: 30.7459, lon: 120.5012, t: 'scenic' },
  { n: '西塘古镇', lat: 30.9406, lon: 120.8844, t: 'scenic' },
  { n: '南浔古镇', lat: 30.8513, lon: 120.4314, t: 'scenic' },
  { n: '千岛湖', lat: 29.6046, lon: 119.0389, t: 'scenic' },
  { n: '普陀山', lat: 30.0063, lon: 122.3886, t: 'scenic' },
  { n: '嵊泗列岛', lat: 30.7258, lon: 122.4512, t: 'scenic' },
  { n: '周庄古镇', lat: 31.1188, lon: 120.8462, t: 'scenic' },
  { n: '同里古镇', lat: 31.1623, lon: 120.7162, t: 'scenic' },
  { n: '甪直古镇', lat: 31.2689, lon: 120.8599, t: 'scenic' },
  { n: '阳朔', lat: 24.7771, lon: 110.4966, t: 'scenic' },
  { n: '漓江', lat: 24.9000, lon: 110.4000, t: 'scenic' },
  { n: '龙脊梯田', lat: 25.8562, lon: 110.1073, t: 'scenic' },
  { n: '凤凰古城', lat: 27.9483, lon: 109.5990, t: 'scenic' },
  { n: '芙蓉镇', lat: 28.7751, lon: 109.9391, t: 'scenic' },
  { n: '婺源', lat: 29.2485, lon: 117.8618, t: 'scenic' },
  { n: '庐山', lat: 29.5500, lon: 115.9820, t: 'scenic' },
  { n: '黄山风景区', lat: 30.1300, lon: 118.1700, t: 'scenic' },
  { n: '宏村', lat: 30.0007, lon: 117.9874, t: 'scenic' },
  { n: '西递', lat: 29.9006, lon: 117.9944, t: 'scenic' },
  { n: '平遥古城', lat: 37.2023, lon: 112.1756, t: 'scenic' },
  { n: '五台山', lat: 38.9869, lon: 113.5964, t: 'scenic' },
  { n: '泰山', lat: 36.2544, lon: 117.1000, t: 'scenic' },
  { n: '曲阜三孔', lat: 35.5807, lon: 116.9865, t: 'scenic' },
  { n: '蓬莱阁', lat: 37.8227, lon: 120.7594, t: 'scenic' },
  { n: '峨眉山', lat: 29.5200, lon: 103.3300, t: 'scenic' },
  { n: '乐山大佛', lat: 29.5450, lon: 103.7700, t: 'scenic' },
  { n: '九寨沟', lat: 33.2600, lon: 103.9200, t: 'scenic' },
  { n: '稻城亚丁', lat: 28.4400, lon: 100.3300, t: 'scenic' },
  { n: '玉龙雪山', lat: 27.1030, lon: 100.1930, t: 'scenic' },
  { n: '泸沽湖', lat: 27.7113, lon: 100.7740, t: 'scenic' },
  { n: '洱海', lat: 25.8000, lon: 100.2000, t: 'scenic' },
  { n: '苍山', lat: 25.6800, lon: 100.1000, t: 'scenic' },
  { n: '喜洲古镇', lat: 25.8500, lon: 100.1300, t: 'scenic' },
  { n: '双廊古镇', lat: 25.9000, lon: 100.1900, t: 'scenic' },
  { n: '布达拉宫', lat: 29.6558, lon: 91.1170, t: 'scenic' },
  { n: '纳木错', lat: 30.7200, lon: 90.6000, t: 'scenic' },
  { n: '林芝桃花沟', lat: 29.6500, lon: 94.3600, t: 'scenic' },
  { n: '莫高窟', lat: 40.0420, lon: 94.8090, t: 'scenic' },
  { n: '鸣沙山月牙泉', lat: 40.0900, lon: 94.6800, t: 'scenic' },
  { n: '张掖丹霞', lat: 38.9300, lon: 100.1300, t: 'scenic' },
  { n: '茶卡盐湖', lat: 36.7550, lon: 99.0864, t: 'scenic' },
  { n: '青海湖', lat: 36.8900, lon: 100.1800, t: 'scenic' },
  { n: '喀纳斯湖', lat: 48.7100, lon: 87.0300, t: 'scenic' },
  { n: '天山天池', lat: 43.8900, lon: 88.1200, t: 'scenic' },
  { n: '长白山天池', lat: 42.0300, lon: 128.0600, t: 'scenic' },
  { n: '漠河北极村', lat: 53.4700, lon: 122.3600, t: 'scenic' },
  { n: '亚龙湾', lat: 18.2285, lon: 109.6384, t: 'scenic' },
  { n: '天涯海角', lat: 18.3019, lon: 109.3661, t: 'scenic' },
  { n: '蜈支洲岛', lat: 18.3100, lon: 109.7600, t: 'scenic' },
  { n: '武夷山', lat: 27.7564, lon: 118.0294, t: 'scenic' },
  { n: '西江千户苗寨', lat: 26.4981, lon: 108.1728, t: 'scenic' },
  { n: '黄果树瀑布', lat: 25.9883, lon: 105.6667, t: 'scenic' },
  { n: '额济纳胡杨林', lat: 41.9700, lon: 101.0700, t: 'scenic' },
  { n: '恩施大峡谷', lat: 30.3000, lon: 109.4800, t: 'scenic' },
  { n: '神农架', lat: 31.7400, lon: 110.6700, t: 'scenic' },
  { n: '三峡大坝', lat: 30.8200, lon: 111.0000, t: 'scenic' },
];

/** 名称归一化：去掉常见后缀 */
export function normalizeName(raw: string): string {
  return (raw || '')
    .trim()
    .replace(/[\s\u3000]+/g, '')
    .replace(/[（(].*?[)）]/g, '');
}

/** 本地库匹配 */
export function resolvePlace(input: string): Place | null {
  const val = normalizeName(input);
  if (!val) return null;
  const base = val.replace(/(特别行政区|自治区|自治州|地区|特区|市|省|县|区)$/, '');

  // 完全匹配
  let hit = PLACES.find((p) => p.n === val) || PLACES.find((p) => p.n === base);
  if (hit) return toPlace(hit);

  // 包含匹配（如「杭州市西湖」→ 杭州）
  const contains = PLACES.filter((p) => val.includes(p.n)).sort((a, b) => b.n.length - a.n.length);
  if (contains.length) return toPlace(contains[0]);

  const reverse = PLACES.filter((p) => p.n.length >= 2 && p.n.includes(val));
  if (reverse.length) return toPlace(reverse[0]);

  return null;
}

function toPlace(p: { n: string; lat: number; lon: number; t: string }): Place {
  return { name: p.n, lat: p.lat, lon: p.lon, type: p.t };
}

/** 类型标签 */
export function typeLabel(place: Place): string {
  if (place.online) return '在线检索';
  switch (place.type) {
    case 'province':
      return '省级行政区';
    case 'city':
      return '城市';
    case 'scenic':
      return '景区';
    default:
      return '地点';
  }
}

/** 天气查询用的城市名：景点要映射到所在城市 */
const WEATHER_CITY_HINT: Record<string, string> = {
  宽窄巷子: '成都',
  锦里: '成都',
  大熊猫繁育研究基地: '成都',
  武侯祠: '成都',
  杜甫草堂: '成都',
  都江堰: '成都',
  青城山: '成都',
  洪崖洞: '重庆',
  磁器口: '重庆',
  解放碑: '重庆',
  故宫: '北京',
  长城: '北京',
  颐和园: '北京',
  天坛: '北京',
  环球影城: '北京',
  外滩: '上海',
  田子坊: '上海',
  豫园: '上海',
  迪士尼: '上海',
  西湖: '杭州',
  千岛湖: '杭州',
  兵马俑: '西安',
  大雁塔: '西安',
  华清池: '西安',
  华山: '西安',
  鼓浪屿: '厦门',
  乌镇: '嘉兴',
  西塘古镇: '嘉兴',
  南浔古镇: '湖州',
  周庄古镇: '苏州',
  同里古镇: '苏州',
  甪直古镇: '苏州',
  阳朔: '桂林',
  漓江: '桂林',
  龙脊梯田: '桂林',
  凤凰古城: '湘西',
  芙蓉镇: '湘西',
  婺源: '上饶',
  庐山: '九江',
  黄山风景区: '黄山',
  宏村: '黄山',
  西递: '黄山',
  平遥古城: '晋中',
  五台山: '忻州',
  泰山: '泰安',
  曲阜三孔: '济宁',
  蓬莱阁: '烟台',
  峨眉山: '乐山',
  乐山大佛: '乐山',
  九寨沟: '阿坝',
  稻城亚丁: '甘孜',
  玉龙雪山: '丽江',
  泸沽湖: '丽江',
  洱海: '大理',
  苍山: '大理',
  喜洲古镇: '大理',
  双廊古镇: '大理',
  布达拉宫: '拉萨',
  纳木错: '拉萨',
  林芝桃花沟: '林芝',
  莫高窟: '敦煌',
  鸣沙山月牙泉: '敦煌',
  张掖丹霞: '张掖',
  茶卡盐湖: '海西',
  青海湖: '海南州',
  喀纳斯湖: '阿勒泰',
  天山天池: '昌吉',
  长白山天池: '白山',
  漠河北极村: '大兴安岭',
  亚龙湾: '三亚',
  天涯海角: '三亚',
  蜈支洲岛: '三亚',
  武夷山: '南平',
  西江千户苗寨: '黔东南',
  黄果树瀑布: '安顺',
  额济纳胡杨林: '阿拉善',
  恩施大峡谷: '恩施',
  神农架: '神农架',
  三峡大坝: '宜昌',
};

export function weatherCityOf(place: Place | null): string {
  if (!place) return '';
  const name = place.name;
  if (/市$/.test(name)) return name;

  for (const key of Object.keys(WEATHER_CITY_HINT)) {
    if (name.includes(key) || key.includes(name)) return WEATHER_CITY_HINT[key];
  }
  if (place.address) {
    const m = place.address.match(/([\u4e00-\u9fa5]{2,8}市)/);
    if (m) return m[1];
  }
  return name;
}