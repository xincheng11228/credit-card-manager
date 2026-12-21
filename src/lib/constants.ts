import type { WaiverPeriod, WaiverType } from "./types";

export const BANKS = [
  "工商银行",
  "农业银行",
  "中国银行",
  "建设银行",
  "交通银行",
  "邮储银行",
  "招商银行",
  "中信银行",
  "浦发银行",
  "民生银行",
  "兴业银行",
  "光大银行",
  "平安银行",
  "广发银行",
  "华夏银行",
  "浙商银行",
  "恒丰银行",
  "渤海银行",
  "上海银行",
  "北京银行",
  "江苏银行",
  "宁波银行",
  "南京银行",
  "杭州银行",
  "汇丰银行",
  "渣打银行",
  "花旗银行",
  "美国运通",
];

export const NETWORKS = [
  "银联",
  "Visa",
  "Mastercard",
  "美国运通",
  "JCB",
  "大来",
  "其他",
];

export const WAIVER_TYPE_OPTIONS: { value: WaiverType; label: string }[] = [
  { value: "none", label: "无免年费条件（免年费或刚性年费）" },
  { value: "amount", label: "年消费满金额免年费" },
  { value: "count", label: "年消费满笔数免年费" },
  { value: "both", label: "金额和笔数都要满足" },
];

export const WAIVER_PERIOD_OPTIONS: { value: WaiverPeriod; label: string }[] =
  [
    { value: "calendar", label: "自然年（1月1日 – 12月31日）" },
    { value: "anniversary", label: "核卡年（按核卡日期滚动 12 个月）" },
  ];

export const BENEFIT_CATEGORIES = [
  "出行",
  "酒店",
  "餐饮",
  "购物",
  "娱乐",
  "保险",
  "积分",
  "生活",
  "其他",
];
