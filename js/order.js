import { itemPrice } from './cart.js';
import { validateEnrollment, rewardAmount } from './stamp.js';
export const STORAGE_KEY = 'supermatcha_kiosk_v1';
export function readState(storage) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null) return { lastOrderNo: 0, rewards: {} };
    const state = JSON.parse(raw);
    if (!state || !Number.isSafeInteger(state.lastOrderNo) || state.lastOrderNo < 0 || !state.rewards || typeof state.rewards !== 'object' || Array.isArray(state.rewards)) throw Error();
    for (const [phone, balance] of Object.entries(state.rewards)) {
      if (!/^010\d{8}$/.test(phone) || !Number.isSafeInteger(balance) || balance < 0) throw Error();
    }
    return state;
  } catch { throw new Error('저장된 주문·적립 정보를 읽을 수 없습니다. 직원에게 문의해 주세요.'); }
}
export class OrderModel {
  constructor(storage) { this.storage = storage; }
  complete(total, enrollment = null, details = null) {
    if (!Number.isSafeInteger(total) || total <= 0) throw new Error('주문 금액을 확인해 주세요.');
    if (enrollment) validateEnrollment(enrollment.phone, enrollment.consent);
    let snapshot = {items: [], orderType: '', method: ''};
    if (details) {
      if (!['먹고 가기', '포장하기'].includes(details.orderType) || !['card', 'kakao', 'toss', 'naver'].includes(details.method) || !Array.isArray(details.items) || !details.items.length) throw new Error('주문 정보를 확인해 주세요.');
      const items = structuredClone(details.items);
      if (items.some(item => !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 10) || items.reduce((sum, item) => sum + itemPrice(item), 0) !== total) throw new Error('주문 내역과 금액이 일치하지 않습니다.');
      snapshot = {items, orderType: details.orderType, method: details.method};
    }
    const state = readState(this.storage);
    const earned = enrollment ? rewardAmount(total) : 0;
    const balance = enrollment ? (state.rewards[enrollment.phone] ?? 0) + earned : 0;
    if (!Number.isSafeInteger(balance)) throw new Error('적립 한도를 초과했습니다. 직원에게 문의해 주세요.');
    if (enrollment) state.rewards[enrollment.phone] = balance;
    const orderNo = state.lastOrderNo + 1;
    if (!Number.isSafeInteger(orderNo)) throw new Error('주문번호를 발급할 수 없습니다. 직원에게 문의해 주세요.');
    state.lastOrderNo = orderNo;
    // One write keeps the order sequence and reward credit atomic.
    try { this.storage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch { throw new Error('주문을 저장하지 못했습니다. 저장 공간을 확인한 후 다시 시도해 주세요.'); }
    return { orderNo, total, earned, balance, ...snapshot };
  }
}
