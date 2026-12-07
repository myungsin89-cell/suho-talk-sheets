import React, { useMemo, useState } from 'react';
import { MissionLog, MissionStatus, Student } from '../types';
import {
  formatStudentLabel,
  getActivityTypeLabel,
  getMissionStatusLabel,
  maskTextNames,
} from '../utils/teacherRecords';
import {
  formatMissionDateAndTime,
  formatMissionVerifiedAt,
} from '../utils/missionTime';
import { ActivityLineIcon } from './WorkbookPrintSheet';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';

interface MissionApprovalModalProps {
  className: string;
  students: Student[];
  missions: MissionLog[];
  anonymize: boolean;
  onRevertMissionApproval: (missionId: string) => Promise<boolean>;
  onRevertTeacherProxyApprovals: (missionIds: string[]) => Promise<boolean>;
  onDeleteMission?: (missionId: string) => Promise<boolean>;
  onClose: () => void;
  onNotice: (msg: string) => void;
}

type StatusFilter = 'verified' | 'all' | 'pending' | 'hold';

const STATUS_BADGE_CLASS: Record<MissionStatus, string> = {
  verified: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  pending: 'bg-[#FEE500]/70 text-[#3C1E1E] border-[#E5D200]',
  hold: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const TEACHER_PROXY_REPLY = '선생님 대신 승인 완료';

export const MissionApprovalModal: React.FC<MissionApprovalModalProps> = ({
  className,
  students,
  missions,
  anonymize,
  onRevertMissionApproval,
  onRevertTeacherProxyApprovals,
  onDeleteMission,
  onClose,
  onNotice,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('verified');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmRevertId, setConfirmRevertId] = useState<string | null>(null);
  const [revertingId, setRevertingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmBulkUndo, setConfirmBulkUndo] = useState(false);
  const [revertingBulk, setRevertingBulk] = useState(false);

  const studentById = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students]
  );

  const orderedMissions = useMemo(() => [...missions].reverse(), [missions]);

  const counts = useMemo(() => {
    let verified = 0;
    let pending = 0;
    let hold = 0;
    for (const m of missions) {
      if (m.status === 'verified') verified += 1;
      else if (m.status === 'pending') pending += 1;
      else hold += 1;
    }
    return {
      all: missions.length,
      verified,
      pending,
      hold,
    };
  }, [missions]);

  const teacherProxyApproved = useMemo(
    () =>
      orderedMissions.filter(
        (m) => m.status === 'verified' && m.reply === TEACHER_PROXY_REPLY
      ),
    [orderedMissions]
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredMissions = useMemo(() => {
    return orderedMissions.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (!normalizedSearch) return true;

      const sender = studentById.get(m.senderId);
      const receiver = studentById.get(m.receiverId);
      const senderLabel =
        m.isPostmasterNote || m.senderId === 'POSTMASTER'
          ? '선생님'
          : formatStudentLabel(sender, anonymize);
      const senderRealLabel = sender ? `${sender.number}번 ${sender.name}` : '';
      const receiverLabel = formatStudentLabel(receiver, anonymize);
      const receiverRealLabel = receiver
        ? `${receiver.number}번 ${receiver.name}`
        : '';

      const haystack = [
        senderLabel,
        senderRealLabel,
        receiverLabel,
        receiverRealLabel,
        m.content,
        maskTextNames(m.content, students, anonymize),
        m.reply || '',
        m.reply ? maskTextNames(m.reply, students, anonymize) : '',
        m.questText || '',
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(normalizedSearch);
    });
  }, [
    orderedMissions,
    statusFilter,
    normalizedSearch,
    studentById,
    anonymize,
    students,
  ]);

  const handleConfirmSingleRevert = async (missionId: string) => {
    if (revertingId || revertingBulk || deletingId) return;
    setRevertingId(missionId);
    try {
      const ok = await onRevertMissionApproval(missionId);
      if (ok) {
        setConfirmRevertId(null);
        onNotice("승인을 취소하여 '승인 대기' 상태로 되돌렸습니다.");
      } else {
        onNotice('승인을 취소하지 못했습니다. 잠시 후 다시 시도해 주세요.');
      }
    } finally {
      setRevertingId(null);
    }
  };

  const handleConfirmDelete = async (mission: MissionLog) => {
    if (!onDeleteMission || deletingId || revertingId || revertingBulk) return;
    setDeletingId(mission.id);
    try {
      const ok = await onDeleteMission(mission.id);
      if (ok) {
        setConfirmDeleteId(null);
        setConfirmRevertId(null);
        onNotice(
          mission.status === 'verified'
            ? '승인된 미션을 삭제하고 점수에서 제외했습니다.'
            : '잘못 보낸 미션 기록을 삭제했습니다.'
        );
      } else {
        onNotice('미션을 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.');
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleConfirmBulkRevertProxy = async () => {
    if (revertingBulk || revertingId || teacherProxyApproved.length === 0) return;
    const targetIds = teacherProxyApproved.map((m) => m.id);
    setRevertingBulk(true);
    try {
      const ok = await onRevertTeacherProxyApprovals(targetIds);
      if (ok) {
        setConfirmBulkUndo(false);
        setConfirmRevertId(null);
        onNotice(
          `선생님 대신 승인으로 처리되었던 ${targetIds.length}건을 '승인 대기'로 되돌렸습니다.`
        );
      } else {
        onNotice('일괄 취소에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      }
    } finally {
      setRevertingBulk(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 no-print"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="미션 승인 내역 및 취소 관리"
        className="bg-white border border-[#E5E7EB] rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 상단 헤더 */}
        <div className="bg-white border-b border-[#E5E7EB] px-4 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FEE500] text-[#3C1E1E] flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-[#767676]">
                {className} · 미션 승인 관리
              </div>
              <h3 className="text-base sm:text-lg font-black text-[#191919] truncate">
                미션 승인 내역 보기 · 승인 취소
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#F5F6F8] text-[#191919]"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 대신 승인 일괄 복구 배너 (해당 내역이 있을 때만 표시) */}
        {teacherProxyApproved.length > 0 && (
          <div className="bg-[#FFFBEB] border-b border-[#FDE68A] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#3C1E1E]">
              <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0" />
              <span>
                이전에 <strong>선생님 대신 승인</strong>으로 처리된 미션{' '}
                <strong className="text-[#B45309]">
                  {teacherProxyApproved.length}건
                </strong>
                이 있습니다.
              </span>
            </div>

            {!confirmBulkUndo ? (
              <button
                type="button"
                disabled={revertingBulk || Boolean(revertingId)}
                onClick={() => setConfirmBulkUndo(true)}
                className="px-3 py-1.5 rounded-lg bg-[#3C1E1E] hover:bg-black text-[#FEE500] text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>대신 승인 일괄 취소 ({teacherProxyApproved.length}건)</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={revertingBulk}
                  onClick={() => void handleConfirmBulkRevertProxy()}
                  className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-black disabled:opacity-50"
                >
                  {revertingBulk ? '취소 처리 중...' : '정말 일괄 취소하기'}
                </button>
                <button
                  type="button"
                  disabled={revertingBulk}
                  onClick={() => setConfirmBulkUndo(false)}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E7EB] text-xs font-bold text-[#767676] hover:text-[#191919]"
                >
                  닫기
                </button>
              </div>
            )}
          </div>
        )}

        {/* 필터 바 & 검색 */}
        <div className="bg-[#FAFAFB] border-b border-[#E5E7EB] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'verified', label: `승인 완료 (${counts.verified})` },
                { id: 'all', label: `전체 (${counts.all})` },
                { id: 'pending', label: `승인 대기 (${counts.pending})` },
                { id: 'hold', label: `잘 모르겠어요 (${counts.hold})` },
              ] as { id: StatusFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.id);
                  setConfirmRevertId(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-[#FEE500] text-[#3C1E1E] border-[#3C1E1E]'
                    : 'bg-white text-[#767676] border-[#E5E7EB] hover:text-[#191919]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#767676] absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="학생 이름 · 미션 내용 · 한마디 검색"
              className="rounded-lg bg-white border border-[#E5E7EB] pl-8 pr-3 py-1.5 text-xs text-[#191919] w-56 focus:outline-none focus:border-[#3C1E1E]"
            />
          </div>
        </div>

        {/* 미션 내역 리스트 */}
        <div className="flex-1 overflow-y-auto bg-[#F5F6F8] p-4 sm:p-6 space-y-3">
          {filteredMissions.length === 0 ? (
            <div className="bg-white rounded-xl border border-dashed border-[#D1D5DB] py-12 text-center text-sm font-bold text-[#767676]">
              해당하는 미션 내역이 없습니다.
            </div>
          ) : (
            filteredMissions.map((m) => {
              const senderStu = studentById.get(m.senderId);
              const receiverStu = studentById.get(m.receiverId);
              const isProxyApproved =
                m.status === 'verified' && m.reply === TEACHER_PROXY_REPLY;
              const isConfirming = confirmRevertId === m.id;
              const isRevertingThis = revertingId === m.id;
              const verifiedLabel = formatMissionVerifiedAt(m);

              return (
                <article
                  key={m.id}
                  className="bg-white rounded-xl border border-[#E5E7EB] p-4 space-y-2.5 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#F5F6F8] border border-[#E5E7EB] text-[11px] font-extrabold text-[#191919]">
                        <ActivityLineIcon
                          type={m.type}
                          className="w-3.5 h-3.5 text-[#D97706]"
                        />
                        {getActivityTypeLabel(m.type, m.isPostmasterNote)}
                        {!m.isPostmasterNote && ` (+${m.points}점)`}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-extrabold ${STATUS_BADGE_CLASS[m.status]}`}
                      >
                        {m.status === 'verified' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        {getMissionStatusLabel(m.status)}
                      </span>

                      {isProxyApproved && (
                        <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-extrabold">
                          선생님 대신 승인
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#767676]">
                      <span>요청: {formatMissionDateAndTime(m)}</span>
                      {m.status === 'verified' && verifiedLabel && (
                        <span className="text-emerald-700 font-bold">
                          승인: {verifiedLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {m.isPostmasterNote || m.senderId === 'POSTMASTER' ? (
                        <span className="px-2 py-0.5 rounded bg-[#3C1E1E] text-[#FEE500] text-[11px] font-black">
                          선생님
                        </span>
                      ) : (
                        <span className="font-black text-[#191919]">
                          {formatStudentLabel(senderStu, anonymize)}
                        </span>
                      )}
                      <ArrowRight className="w-3.5 h-3.5 text-[#D97706]" />
                      <span className="font-extrabold text-[#3C1E1E]">
                        {formatStudentLabel(receiverStu, anonymize)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {m.status === 'verified' &&
                        (!isConfirming ? (
                          <button
                            type="button"
                            disabled={Boolean(revertingId || deletingId) || revertingBulk}
                            onClick={() => {
                              setConfirmDeleteId(null);
                              setConfirmRevertId(m.id);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-extrabold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>승인 취소</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={isRevertingThis}
                              onClick={() =>
                                void handleConfirmSingleRevert(m.id)
                              }
                              className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-black disabled:opacity-50"
                            >
                              {isRevertingThis ? '취소 중...' : '취소 확정'}
                            </button>
                            <button
                              type="button"
                              disabled={isRevertingThis}
                              onClick={() => setConfirmRevertId(null)}
                              className="px-2 py-1 rounded-lg bg-white border border-[#E5E7EB] text-xs font-bold text-[#767676] hover:text-[#191919]"
                            >
                              유지
                            </button>
                          </>
                        ))}
                      {onDeleteMission &&
                        (confirmDeleteId !== m.id ? (
                          <button
                            type="button"
                            disabled={Boolean(revertingId || deletingId) || revertingBulk}
                            onClick={() => {
                              setConfirmRevertId(null);
                              setConfirmDeleteId(m.id);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-red-50 text-[#767676] hover:text-red-700 border border-[#E5E7EB] hover:border-red-200 text-xs font-extrabold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>삭제</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={deletingId === m.id}
                              onClick={() => void handleConfirmDelete(m)}
                              className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-black disabled:opacity-50"
                            >
                              {deletingId === m.id
                                ? '삭제 중...'
                                : m.status === 'verified'
                                ? '삭제(점수 제외)'
                                : '삭제 확정'}
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === m.id}
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-lg bg-white border border-[#E5E7EB] text-xs font-bold text-[#767676] hover:text-[#191919]"
                            >
                              닫기
                            </button>
                          </>
                        ))}
                    </div>
                  </div>

                  {m.questText && (
                    <div className="rounded-lg bg-[#FFF5D6] border border-[#E9D9AE] px-3 py-1.5 text-[11px] font-bold text-[#735020]">
                      주간 미션: {m.questText}
                    </div>
                  )}

                  <p className="rounded-lg bg-[#FAFAFB] border border-[#E5E7EB] p-3 text-sm text-[#191919] leading-relaxed whitespace-pre-wrap">
                    {maskTextNames(m.content, students, anonymize)}
                  </p>

                  {m.reply && m.reply.trim() && (
                    <div className="rounded-lg bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2 text-xs font-semibold text-[#3C1E1E]">
                      <span className="font-extrabold text-[#B45309]">
                        {isProxyApproved ? '승인 메모:' : '친구 한마디:'}
                      </span>{' '}
                      “{maskTextNames(m.reply, students, anonymize)}”
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>

        {/* 하단 안내 푸터 */}
        <div className="bg-white border-t border-[#E5E7EB] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#767676] shrink-0">
          <span>
            승인을 취소하면 미션이 <strong>승인 대기</strong> 상태로 돌아가고
            학생 점수도 즉시 다시 계산됩니다.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#3C1E1E] text-white text-xs font-extrabold hover:bg-black"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
};
