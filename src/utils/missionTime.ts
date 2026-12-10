import { getTodayDateKey } from '../data/mockData';
import { MissionLog } from '../types';

/**
 * 현재 시각을 "M월 D일 HH:MM" 형식의 표시 문자열로 변환합니다.
 */
export const formatNowDateTimeLabel = (date: Date = new Date()): string => {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${month}월 ${day}일 ${hours}:${minutes}`;
};

/**
 * Google Sheets 등에서 Date 문자열("Tue Dec 08 2026...")이나 "2026. 12. 8"로
 * 변환되어 들어온 날짜를 표준 "YYYY-MM-DD" 문자열로 정규화합니다.
 */
export const normalizeDateKey = (raw?: unknown): string => {
  if (!raw) return '';
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return '';
    return `${raw.getFullYear()}-${String(raw.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(raw.getDate()).padStart(2, '0')}`;
  }
  const str = String(raw).trim();
  if (!str) return '';

  if (!/T\d{2}:\d{2}/.test(str)) {
    const dateOnlyMatch = str.match(
      /^(\d{4})\s*(?:[-./]|년)\s*(\d{1,2})\s*(?:[-./]|월)\s*(\d{1,2})(?:\s*일)?(?=$|\s|\.)/
    );
    if (dateOnlyMatch) {
      return `${dateOnlyMatch[1]}-${String(Number(dateOnlyMatch[2])).padStart(
        2,
        '0'
      )}-${String(Number(dateOnlyMatch[3])).padStart(2, '0')}`;
    }
  }

  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(parsed.getDate()).padStart(2, '0')}`;
  }

  return str;
};

/**
 * YYYY-MM-DD 형식의 날짜 키를 "M월 D일" 문자열로 변환합니다.
 */
export const formatDateKeyToKorean = (dateKey?: string): string => {
  const normalized = normalizeDateKey(dateKey);
  if (!normalized) return '';
  const match = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  return `${Number(match[2])}월 ${Number(match[3])}일`;
};

const extractTimePart = (label?: string): string => {
  if (!label) return '';
  const match = label.match(/\b(\d{1,2}:\d{2})\b/);
  return match ? match[1] : '';
};

/**
 * 미션 작성 시각을 실제 날짜 포함 문자열("M월 D일 HH:MM")로 반환합니다.
 * 기존에 "오늘 HH:MM"으로 저장된 레코드도 dateKey를 이용해 작성일 날짜로 복원합니다.
 */
export const formatMissionCreatedAt = (
  mission: Pick<MissionLog, 'dateKey' | 'createdAt'>
): string => {
  const raw = (mission.createdAt || '').trim();
  const dateLabel = formatDateKeyToKorean(mission.dateKey);

  if (/^오늘(\s|$)/.test(raw)) {
    const rest = raw.replace(/^오늘\s*/, '').trim();
    if (dateLabel) {
      return rest ? `${dateLabel} ${rest}` : dateLabel;
    }
    return rest || raw;
  }

  if (raw) return raw;
  return dateLabel;
};

/**
 * 교사용 목록/상세 화면에서 "YYYY-MM-DD · HH:MM" 형식으로 표시합니다.
 */
export const formatMissionDateAndTime = (
  mission: Pick<MissionLog, 'dateKey' | 'createdAt'>
): string => {
  const dateKey = normalizeDateKey(mission.dateKey);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    const time = extractTimePart(mission.createdAt);
    return time ? `${dateKey} · ${time}` : dateKey;
  }
  return formatMissionCreatedAt(mission);
};

/**
 * 미션 승인 시각을 표시합니다.
 * 기존에 "오늘 HH:MM"으로 저장된 레코드의 경우, 작성일이 오늘이면 오늘 날짜를 붙이고
 * 이전 날짜 레코드면 잘못된 "오늘" 표기를 제거해 시각만 표시합니다.
 */
export const formatMissionVerifiedAt = (
  mission: Pick<MissionLog, 'dateKey' | 'verifiedAt'>
): string => {
  const raw = (mission.verifiedAt || '').trim();
  if (!raw) return '';

  if (/^오늘(\s|$)/.test(raw)) {
    const rest = raw.replace(/^오늘\s*/, '').trim();
    const normalizedKey = normalizeDateKey(mission.dateKey);
    if (normalizedKey === getTodayDateKey()) {
      const todayKorean = formatDateKeyToKorean(normalizedKey);
      return rest ? `${todayKorean} ${rest}` : todayKorean;
    }
    return rest;
  }

  return raw;
};
