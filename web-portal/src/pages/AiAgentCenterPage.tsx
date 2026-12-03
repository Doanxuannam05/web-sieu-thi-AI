import React, { useEffect, useState } from 'react';
import { api, formatVnd } from '../services/api';
import { UserProfile } from '../store/authStore';

interface AiAgentCenterPageProps {
  user: UserProfile;
}

interface ToolTrace {
  tool: string;
  summary: string;
  resultCount: number;
}

interface FefoProposal {
  id: string;
  actionType: 'CreateClearanceVoucher' | 'TransferBatch' | string;
  priority: string;
  title: string;
  reason: string;
  estimatedSavedRevenue: number;
  branchId: number;
  branchName: string;
  productId: number;
  productName: string;
  batchId?: number | null;
  batchCode?: string | null;
  daysLeft: number;
  quantityRemaining: number;
  suggestedVoucherCode?: string | null;
  voucherName?: string | null;
  discountPercent?: number | null;
  minOrderAmount?: number | null;
  usageLimit?: number | null;
  validDays?: number | null;
  targetBranchId?: number | null;
  targetBranchName?: string | null;
  transferQuantity?: number | null;
}

interface FefoOpsResponse {
  summary: string;
  modelUsed: string;
  toolTraces: ToolTrace[];
  proposals: FefoProposal[];
}

interface AprioriRule {
  antecedents: string[];
  consequents: string[];
  support: number;
  confidence: number;
  lift: number;
}

interface BiMessage {
  role: 'user' | 'assistant';
  content: string;
  modelUsed?: string;
  toolTraces?: ToolTrace[];
  highlights?: Array<{ label: string; value: string }>;
  aprioriRules?: AprioriRule[];
}

const BI_QUICK_PROMPTS = [
  'So sánh doanh thu và biên lợi nhuận các chi nhánh',
  'Phân tích Top sản phẩm và luật mua kèm Apriori',
  'Cảnh báo rủi ro tồn kho cận date và sắp hết hàng',
];

export const AiAgentCenterPage: React.FC<AiAgentCenterPageProps> = ({ user }) => {
  const isAdmin = user.role === 'Admin';
  const [subTab, setSubTab] = useState<'fefo' | 'bi'>('fefo');
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>(
    isAdmin ? '' : String(user.branchId || '')
  );
  const [nearExpiryDays, setNearExpiryDays] = useState<number>(14);

  // Agent 2: FEFO Ops State
  const [fefoLoading, setFefoLoading] = useState(false);
  const [fefoData, setFefoData] = useState<FefoOpsResponse | null>(null);
  const [executingId, setExecutingId] = useState<string | null>(null);
  const [executedMap, setExecutedMap] = useState<
    Record<string, { referenceCode: string; message: string }>
  >({});

  // Agent 3: BI Copilot State
  const [biMessages, setBiMessages] = useState<BiMessage[]>([
    {
      role: 'assistant',
      content: `Chào ${user.fullName}. Tôi là BI Analytics Copilot kết nối trực tiếp dữ liệu SQL Server và thuật toán Apriori của WinMart Đà Nẵng. Chọn một câu hỏi nhanh hoặc đặt câu hỏi phân tích bên dưới.`,
    },
  ]);
  const [biInput, setBiInput] = useState('');
  const [biLoading, setBiLoading] = useState(false);

  useEffect(() => {
    if (isAdmin) {
      api
        .get('/branches', { params: { includeInactive: false } })
        .then((res) => setBranches(res.data))
        .catch(() => setBranches([]));
    }
  }, [isAdmin]);

  const runFefoAnalysis = async () => {
    setFefoLoading(true);
    try {
      const { data } = await api.post('/ai/agents/fefo-ops', {
        branchId: isAdmin ? (selectedBranchId ? Number(selectedBranchId) : null) : user.branchId,
        nearExpiryDays,
      });
      setFefoData(data);
    } catch (err: any) {
      alert(err.response?.data?.error || 'Không thể chạy phân tích FEFO Ops Agent.');
    } finally {
      setFefoLoading(false);
    }
  };

  useEffect(() => {
    runFefoAnalysis();
  }, [selectedBranchId, nearExpiryDays]);

  const handleApproveAndExecute = async (p: FefoProposal) => {
    setExecutingId(p.id);
    try {
      const { data } = await api.post('/ai/agents/fefo-ops/execute', {
        actionType: p.actionType,
        branchId: p.branchId,
        productId: p.productId,
        voucherCode: p.suggestedVoucherCode,
        voucherName: p.voucherName,
        discountPercent: p.discountPercent,
        minOrderAmount: p.minOrderAmount,
        usageLimit: p.usageLimit,
        validDays: p.validDays,
        batchId: p.batchId,
        targetBranchId: p.targetBranchId,
        transferQuantity: p.transferQuantity,
        note: `Phê duyệt đề xuất ${p.id} từ FEFO Ops Agent`,
      });
      setExecutedMap((prev) => ({
        ...prev,
        [p.id]: { referenceCode: data.referenceCode, message: data.message },
      }));
    } catch (err: any) {
      alert(err.response?.data?.error || 'Thực thi đề xuất thất bại.');
    } finally {
      setExecutingId(null);
    }
  };

  const sendBiPrompt = async (text?: string) => {
    const content = (text ?? biInput).trim();
    if (!content || biLoading) return;

    const nextHistory: BiMessage[] = [...biMessages, { role: 'user', content }];
    setBiMessages(nextHistory);
    if (!text) setBiInput('');
    setBiLoading(true);

    try {
      const { data } = await api.post('/ai/agents/bi-copilot', {
        branchId: isAdmin ? (selectedBranchId ? Number(selectedBranchId) : null) : user.branchId,
        messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
      });
      setBiMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.reply,
          modelUsed: data.modelUsed,
          toolTraces: data.toolTraces,
          highlights: data.highlights,
          aprioriRules: data.aprioriRules,
        },
      ]);
    } catch (err: any) {
      setBiMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: err.response?.data?.error || 'Không thể kết nối BI Analytics Copilot lúc này.',
        },
      ]);
    } finally {
      setBiLoading(false);
    }
  };

  const priorityBadge = (priority: string) => {
    const p = priority.toLowerCase();
    if (p === 'high') return 'bg-red-50 text-red-700 border-red-200';
    if (p === 'medium') return 'bg-amber-50 text-amber-700 border-amber-200';
    return 'bg-zinc-100 text-zinc-700 border-zinc-200';
  };

  const priorityLabel = (priority: string) => {
    const p = priority.toLowerCase();
    if (p === 'high') return 'Khẩn cấp';
    if (p === 'medium') return 'Ưu tiên cao';
    return 'Theo dõi';
  };

  return (
    <div className="space-y-8">
      {/* Header + Sub-tabs + Scope Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">Trung tâm AI Agents</h1>

          <div className="inline-flex items-center bg-zinc-100 p-1 rounded-lg">
            <button
              onClick={() => setSubTab('fefo')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                subTab === 'fefo'
                  ? 'bg-zinc-950 text-white'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              FEFO Ops Agent
            </button>
            <button
              onClick={() => setSubTab('bi')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                subTab === 'bi'
                  ? 'bg-zinc-950 text-white'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              BI Analytics Copilot
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin ? (
            <select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="h-9 px-3 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-700 outline-none focus:border-zinc-900"
            >
              <option value="">Tất cả chi nhánh</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="h-9 px-3 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-600 inline-flex items-center">
              {user.branchName || 'Chi nhánh hiện tại'}
            </span>
          )}

          {subTab === 'fefo' && (
            <>
              <select
                value={nearExpiryDays}
                onChange={(e) => setNearExpiryDays(Number(e.target.value))}
                className="h-9 px-3 rounded-lg bg-white border border-zinc-200 text-xs font-medium text-zinc-700 outline-none focus:border-zinc-900"
              >
                <option value={7}>Cửa sổ 7 ngày</option>
                <option value={14}>Cửa sổ 14 ngày</option>
                <option value={30}>Cửa sổ 30 ngày</option>
              </select>

              <button
                onClick={runFefoAnalysis}
                disabled={fefoLoading}
                className="h-9 px-4 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
              >
                {fefoLoading ? 'Đang quét kho...' : 'Quét & Đề xuất FEFO'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* SUB-TAB 1: FEFO OPS AGENT (HUMAN-IN-THE-LOOP) */}
      {subTab === 'fefo' && (
        <div className="space-y-6">
          {fefoLoading && !fefoData ? (
            <div className="bg-white rounded-2xl border border-zinc-200/80 p-12 text-center text-sm text-zinc-400">
              FEFO Ops Agent đang kiểm tra hạn sử dụng các lô hàng và tốc độ bán...
            </div>
          ) : fefoData ? (
            <>
              {/* Summary + Tool Trace Strip */}
              <div className="bg-white rounded-2xl border border-zinc-200/80 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Tóm tắt điều hành FEFO
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400">{fefoData.modelUsed}</span>
                </div>
                <p className="text-sm text-zinc-800 leading-relaxed">{fefoData.summary}</p>
                {fefoData.toolTraces.length > 0 && (
                  <div className="pt-2 border-t border-zinc-100 flex flex-wrap gap-2">
                    {fefoData.toolTraces.map((tr, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-md bg-zinc-50 border border-zinc-200/80 text-[11px] text-zinc-600 font-medium"
                      >
                        <span className="font-mono text-zinc-900">{tr.tool}</span> · {tr.summary}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Action Proposals */}
              {fefoData.proposals.length === 0 ? (
                <div className="bg-white rounded-2xl border border-zinc-200/80 p-12 text-center text-sm text-zinc-500">
                  Không có lô hàng nào cần xử lý gấp trong cửa sổ đã chọn.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {fefoData.proposals.map((p) => {
                    const done = executedMap[p.id];
                    const isTransfer = p.actionType === 'TransferBatch';
                    return (
                      <div
                        key={p.id}
                        className="bg-white rounded-2xl border border-zinc-200/80 p-6 flex flex-col justify-between gap-5"
                      >
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${priorityBadge(
                                  p.priority
                                )}`}
                              >
                                {priorityLabel(p.priority)}
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full bg-zinc-100 text-zinc-700 text-[11px] font-semibold">
                                {isTransfer ? 'Điều chuyển liên chi nhánh' : 'Voucher xả kho'}
                              </span>
                            </div>
                            <span className="text-xs font-mono text-zinc-400">
                              HSD còn {p.daysLeft} ngày
                            </span>
                          </div>

                          <h3 className="text-base font-bold text-zinc-950">{p.title}</h3>
                          <p className="text-xs text-zinc-600 leading-relaxed">{p.reason}</p>

                          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-zinc-100 text-xs">
                            <div>
                              <span className="text-zinc-400">Lô / Chi nhánh</span>
                              <p className="font-semibold text-zinc-800 mt-0.5">
                                {p.batchCode || `SKU #${p.productId}`} · {p.branchName}
                              </p>
                            </div>
                            <div>
                              <span className="text-zinc-400">
                                {isTransfer ? 'Điều chuyển sang' : 'Thông số Voucher'}
                              </span>
                              <p className="font-semibold text-zinc-800 mt-0.5">
                                {isTransfer
                                  ? `${p.targetBranchName} (${p.transferQuantity} đv)`
                                  : `${p.suggestedVoucherCode} · -${p.discountPercent}% · ${p.validDays} ngày`}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <span className="text-[11px] text-zinc-400">Doanh thu dự kiến thu hồi</span>
                            <p className="text-base font-bold text-emerald-700">
                              {formatVnd(p.estimatedSavedRevenue)}
                            </p>
                          </div>

                          {done ? (
                            <div className="text-right">
                              <span className="inline-block px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                                Đã thực thi · {done.referenceCode}
                              </span>
                            </div>
                          ) : (
                            <button
                              onClick={() => handleApproveAndExecute(p)}
                              disabled={executingId === p.id}
                              className="px-4 py-2 rounded-lg bg-zinc-950 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                            >
                              {executingId === p.id ? 'Đang thực thi...' : 'Phê duyệt & Thực thi'}
                            </button>
                          )}
                        </div>

                        {done && (
                          <p className="text-xs text-emerald-700 bg-emerald-50/70 px-3 py-2 rounded-lg">
                            {done.message}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : null}
        </div>
      )}

      {/* SUB-TAB 2: BI ANALYTICS COPILOT */}
      {subTab === 'bi' && (
        <div className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden flex flex-col">
          {/* Quick Prompts Strip */}
          <div className="px-6 py-4 border-b border-zinc-100 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-zinc-400 mr-1">Gợi ý phân tích:</span>
            {BI_QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                onClick={() => sendBiPrompt(q)}
                disabled={biLoading}
                className="px-3 py-1.5 rounded-lg bg-zinc-50 hover:bg-zinc-950 hover:text-white border border-zinc-200/80 text-xs font-medium text-zinc-700 transition cursor-pointer disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Messages */}
          <div className="p-6 space-y-5 max-h-[540px] overflow-y-auto">
            {biMessages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                } space-y-2`}
              >
                <div
                  className={`max-w-3xl rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-zinc-950 text-white'
                      : 'bg-zinc-50 border border-zinc-200/80 text-zinc-800'
                  }`}
                >
                  {msg.content}
                </div>

                {msg.role === 'assistant' && msg.toolTraces && msg.toolTraces.length > 0 && (
                  <div className="max-w-3xl flex flex-wrap items-center gap-1.5">
                    {msg.modelUsed && (
                      <span className="text-[11px] font-mono text-zinc-400 mr-1">
                        {msg.modelUsed}
                      </span>
                    )}
                    {msg.toolTraces.map((tr, tIdx) => (
                      <span
                        key={tIdx}
                        className="px-2 py-0.5 rounded bg-white border border-zinc-200 text-[11px] text-zinc-600"
                      >
                        <span className="font-mono text-zinc-900">{tr.tool}</span> · {tr.summary}
                      </span>
                    ))}
                  </div>
                )}

                {msg.role === 'assistant' && msg.highlights && msg.highlights.length > 0 && (
                  <div className="w-full max-w-3xl grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    {msg.highlights.map((h, hIdx) => (
                      <div
                        key={hIdx}
                        className="p-3 rounded-xl bg-white border border-zinc-200/80"
                      >
                        <p className="text-[11px] text-zinc-400">{h.label}</p>
                        <p className="text-xs font-bold text-zinc-950 mt-0.5">{h.value}</p>
                      </div>
                    ))}
                  </div>
                )}

                {msg.role === 'assistant' && msg.aprioriRules && msg.aprioriRules.length > 0 && (
                  <div className="w-full max-w-3xl border border-zinc-200/80 rounded-xl overflow-hidden bg-white">
                    <div className="px-4 py-2.5 border-b border-zinc-100 text-xs font-semibold text-zinc-700">
                      Luật kết hợp Apriori (Market Basket Analysis)
                    </div>
                    <table className="w-full text-left text-xs">
                      <thead className="bg-zinc-50 text-zinc-500">
                        <tr>
                          <th className="px-4 py-2 font-medium">Sản phẩm gốc</th>
                          <th className="px-4 py-2 font-medium">Thường mua kèm</th>
                          <th className="px-4 py-2 font-medium text-right">Support</th>
                          <th className="px-4 py-2 font-medium text-right">Confidence</th>
                          <th className="px-4 py-2 font-medium text-right">Lift</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {msg.aprioriRules.map((rule, rIdx) => (
                          <tr key={rIdx}>
                            <td className="px-4 py-2 font-medium text-zinc-900">
                              {rule.antecedents.join(' + ')}
                            </td>
                            <td className="px-4 py-2 text-zinc-700">
                              {rule.consequents.join(' + ')}
                            </td>
                            <td className="px-4 py-2 text-right font-mono text-zinc-600">
                              {(rule.support * 100).toFixed(1)}%
                            </td>
                            <td className="px-4 py-2 text-right font-mono font-semibold text-zinc-900">
                              {(rule.confidence * 100).toFixed(0)}%
                            </td>
                            <td className="px-4 py-2 text-right font-mono font-semibold text-emerald-700">
                              {rule.lift.toFixed(2)}x
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}

            {biLoading && (
              <div className="text-xs text-zinc-400">
                BI Copilot đang gọi tool truy vấn số liệu SQL & Apriori...
              </div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendBiPrompt();
            }}
            className="px-6 py-4 border-t border-zinc-100 flex items-center gap-3 bg-zinc-50/50"
          >
            <input
              value={biInput}
              onChange={(e) => setBiInput(e.target.value)}
              placeholder="Hỏi về doanh thu chi nhánh, biên lợi nhuận, top sản phẩm hoặc tồn kho cận date..."
              className="flex-1 h-10 px-4 rounded-lg bg-white border border-zinc-200 text-sm outline-none focus:border-zinc-950"
            />
            <button
              type="submit"
              disabled={biLoading || !biInput.trim()}
              className="h-10 px-5 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-40"
            >
              Gửi phân tích
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
