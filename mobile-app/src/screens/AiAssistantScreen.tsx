import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, formatVnd } from '../services/api';
import { useApp } from '../context/AppContext';
import { COLORS, RADIUS, SHADOWS } from '../theme/tokens';
import { AiMealPlanResponse, ShoppingChatMessage } from '../types/models';

const GOALS = ['Eat Clean', 'Gia đình có trẻ nhỏ', 'Nấu ăn nhanh', 'Tiết kiệm'];
const QUICK_BUDGETS = [100000, 150000, 200000, 300000, 500000];
const STARTER_PROMPTS = [
  'Gợi ý bữa tối Eat Clean 200k cho 2 người',
  'Tìm sản phẩm cận date đang ưu đãi tại chi nhánh',
  'Gợi ý combo nấu ăn nhanh và mã giảm giá tốt nhất',
];

export const AiAssistantScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { branchId, activeBranch, cart, user, applyAiCartProposal } = useApp();

  const [mode, setMode] = useState<'chat' | 'meal'>('chat');

  // Chat agent state
  const [messages, setMessages] = useState<ShoppingChatMessage[]>([
    {
      role: 'assistant',
      content:
        'Xin chào! Tôi là AI Trợ lý đi chợ của WinMart Đà Nẵng. Bạn cần gợi ý thực đơn theo ngân sách, tìm hàng cận date hay tối ưu giỏ hàng & voucher? Hãy nhắn cho tôi nhé.',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  // Meal planner state
  const [budget, setBudget] = useState('200000');
  const [servings, setServings] = useState(2);
  const [dietGoal, setDietGoal] = useState('Eat Clean');
  const [extraPrompt, setExtraPrompt] = useState('');
  const [mealLoading, setMealLoading] = useState(false);
  const [plan, setPlan] = useState<AiMealPlanResponse | null>(null);

  const sendChat = async (preset?: string) => {
    const content = (preset ?? chatInput).trim();
    if (!content || chatLoading) return;

    const nextHistory: ShoppingChatMessage[] = [
      ...messages,
      { role: 'user', content },
    ];
    setMessages(nextHistory);
    if (!preset) setChatInput('');
    setChatLoading(true);
    setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 80);

    try {
      const { data } = await api.post('/ai/agents/shopping', {
        branchId,
        messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        currentCartProductIds: cart.map((c) => c.productId),
        customerPhone: user?.phoneNumber || null,
      });

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.reply,
          modelUsed: data.modelUsed,
          toolTraces: data.toolTraces,
          cartProposal: data.cartProposal,
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content:
            err.response?.data?.error ||
            'Không thể kết nối AI Trợ lý lúc này. Vui lòng thử lại sau.',
        },
      ]);
    } finally {
      setChatLoading(false);
      setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 120);
    }
  };

  const handleGenerateMealPlan = async () => {
    setMealLoading(true);
    try {
      const { data } = await api.post<AiMealPlanResponse>('/ai/meal-plan', {
        branchId,
        budget: Number(budget) || 200000,
        servings,
        dietGoal,
        extraPrompt: extraPrompt.trim() || null,
      });
      setPlan(data);
    } catch (err: any) {
      Alert.alert(
        'Lỗi AI Thực đơn',
        err.response?.data?.error || 'Không thể tạo thực đơn lúc này.'
      );
    } finally {
      setMealLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Top Header & Mode Switch */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 14) }]}>
        <View style={styles.titleRow}>
          <View style={styles.aiBadge}>
            <Ionicons name="sparkles" size={16} color="#FFFFFF" />
          </View>
          <Text style={styles.title}>AI Trợ lý đi chợ</Text>
        </View>

        <View style={styles.segment}>
          <TouchableOpacity
            style={[styles.segBtn, mode === 'chat' && styles.segBtnActive]}
            onPress={() => setMode('chat')}
          >
            <Ionicons
              name="chatbubble-ellipses-outline"
              size={14}
              color={mode === 'chat' ? COLORS.ink900 : COLORS.ink500}
            />
            <Text style={[styles.segText, mode === 'chat' && styles.segTextActive]}>
              Trợ lý Chat
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.segBtn, mode === 'meal' && styles.segBtnActive]}
            onPress={() => setMode('meal')}
          >
            <Ionicons
              name="restaurant-outline"
              size={14}
              color={mode === 'meal' ? COLORS.ink900 : COLORS.ink500}
            />
            <Text style={[styles.segText, mode === 'meal' && styles.segTextActive]}>
              Lên thực đơn
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {mode === 'chat' ? (
        <>
          <ScrollView
            ref={chatScrollRef}
            style={{ flex: 1 }}
            contentContainerStyle={styles.chatContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Starter Prompt Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
            >
              {STARTER_PROMPTS.map((prompt) => (
                <TouchableOpacity
                  key={prompt}
                  style={styles.promptChip}
                  onPress={() => sendChat(prompt)}
                >
                  <Ionicons name="sparkles-outline" size={13} color={COLORS.primary} />
                  <Text style={styles.promptText}>{prompt}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              return (
                <View
                  key={idx}
                  style={[
                    styles.bubbleWrap,
                    isUser ? styles.bubbleWrapUser : styles.bubbleWrapAi,
                  ]}
                >
                  <View
                    style={[
                      styles.bubble,
                      isUser ? styles.bubbleUser : [styles.bubbleAi, SHADOWS.card],
                    ]}
                  >
                    {!isUser && !!msg.modelUsed && (
                      <View style={styles.modelRow}>
                        <Text style={styles.modelBadge}>{msg.modelUsed}</Text>
                        {!!msg.toolTraces?.length && (
                          <Text style={styles.traceCount}>
                            {msg.toolTraces.length} công cụ tồn kho
                          </Text>
                        )}
                      </View>
                    )}

                    <Text
                      style={[
                        styles.bubbleText,
                        isUser ? { color: '#FFFFFF' } : { color: COLORS.ink800 },
                      ]}
                    >
                      {msg.content}
                    </Text>

                    {msg.cartProposal && msg.cartProposal.items.length > 0 && (
                      <View style={styles.proposalCard}>
                        <View style={styles.proposalHeader}>
                          <Ionicons
                            name="bag-check-outline"
                            size={15}
                            color={COLORS.emerald}
                          />
                          <Text style={styles.proposalTitle}>
                            Đề xuất giỏ hàng ({msg.cartProposal.items.length} món)
                          </Text>
                        </View>

                        {msg.cartProposal.items.map((it) => (
                          <View key={it.productId} style={styles.proposalRow}>
                            <Text style={styles.proposalItemName} numberOfLines={1}>
                              {it.productName} × {it.quantity} {it.unit}
                            </Text>
                            <Text style={styles.proposalItemPrice}>
                              {formatVnd(it.lineTotal)}
                            </Text>
                          </View>
                        ))}

                        {!!msg.cartProposal.voucherCode && (
                          <View style={styles.proposalVoucher}>
                            <Ionicons
                              name="pricetag-outline"
                              size={12}
                              color={COLORS.primary}
                            />
                            <Text style={styles.proposalVoucherText}>
                              Mã gợi ý: {msg.cartProposal.voucherCode}
                            </Text>
                          </View>
                        )}

                        <View style={styles.proposalTotalRow}>
                          <Text style={styles.proposalTotalLabel}>Tạm tính tối ưu</Text>
                          <Text style={styles.proposalTotalVal}>
                            {formatVnd(msg.cartProposal.estimatedTotal)}
                          </Text>
                        </View>

                        <TouchableOpacity
                          style={styles.applyProposalBtn}
                          onPress={() =>
                            applyAiCartProposal(
                              msg.cartProposal!.items,
                              msg.cartProposal!.voucherCode,
                              msg.cartProposal!.recommendedPointsToRedeem
                            )
                          }
                        >
                          <Ionicons name="cart-outline" size={15} color="#FFFFFF" />
                          <Text style={styles.applyProposalText}>
                            Áp dụng vào giỏ hàng (1 chạm)
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                </View>
              );
            })}

            {chatLoading && (
              <View style={[styles.bubble, styles.bubbleAi, styles.loadingBubble]}>
                <ActivityIndicator size="small" color={COLORS.primary} />
                <Text style={styles.loadingText}>
                  AI đang kiểm tra tồn kho và voucher tại chi nhánh...
                </Text>
              </View>
            )}
          </ScrollView>

          <View style={styles.chatInputBar}>
            <TextInput
              style={styles.chatInput}
              placeholder="Nhắn cho AI (VD: nấu canh chua cá 150k)..."
              placeholderTextColor={COLORS.ink400}
              value={chatInput}
              onChangeText={setChatInput}
              onSubmitEditing={() => sendChat()}
              returnKeyType="send"
            />
            <TouchableOpacity
              style={[
                styles.sendBtn,
                (!chatInput.trim() || chatLoading) && { opacity: 0.45 },
              ]}
              disabled={!chatInput.trim() || chatLoading}
              onPress={() => sendChat()}
            >
              <Ionicons name="send" size={16} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.mealContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.card, SHADOWS.card]}>
            <Text style={styles.label}>Ngân sách tối đa (VND)</Text>
            <View style={styles.chipRow}>
              {QUICK_BUDGETS.map((val) => {
                const active = Number(budget) === val;
                return (
                  <TouchableOpacity
                    key={val}
                    onPress={() => setBudget(String(val))}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {val / 1000}k
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={budget}
              onChangeText={setBudget}
              placeholder="200000"
            />

            <View style={styles.servingsRow}>
              <Text style={styles.label}>Số khẩu phần ăn</Text>
              <View style={styles.stepper}>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => setServings((s) => Math.max(1, s - 1))}
                >
                  <Ionicons name="remove" size={15} color={COLORS.ink900} />
                </TouchableOpacity>
                <Text style={styles.stepVal}>{servings} người</Text>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => setServings((s) => Math.min(8, s + 1))}
                >
                  <Ionicons name="add" size={15} color={COLORS.ink900} />
                </TouchableOpacity>
              </View>
            </View>

            <Text style={styles.label}>Mục tiêu dinh dưỡng</Text>
            <View style={styles.chipRow}>
              {GOALS.map((g) => {
                const active = dietGoal === g;
                return (
                  <TouchableOpacity
                    key={g}
                    onPress={() => setDietGoal(g)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {g}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.label}>Ghi chú thêm (tùy chọn)</Text>
            <TextInput
              style={styles.input}
              placeholder="VD: Không ăn cay, ưu tiên món luộc hoặc salad..."
              value={extraPrompt}
              onChangeText={setExtraPrompt}
            />

            <TouchableOpacity
              style={[styles.generateBtn, mealLoading && { opacity: 0.7 }]}
              onPress={handleGenerateMealPlan}
              disabled={mealLoading}
            >
              {mealLoading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="sparkles" size={16} color="#FFFFFF" />
                  <Text style={styles.generateText}>Lên thực đơn theo tồn kho</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {plan && (
            <View style={[styles.resultCard, SHADOWS.card]}>
              <View style={styles.resultHeader}>
                <Text style={styles.resultTitle}>Thực đơn đề xuất</Text>
                <Text style={styles.modelBadge}>{plan.modelUsed}</Text>
              </View>
              <Text style={styles.resultSummary}>{plan.summary}</Text>

              <Text style={styles.subHeading}>Món ăn gợi ý</Text>
              {plan.dishes?.map((d, idx) => (
                <View key={idx} style={styles.dishBox}>
                  <View style={styles.dishTop}>
                    <Text style={styles.dishName}>{d.dishName}</Text>
                    <Text style={styles.dishMeal}>{d.mealTime}</Text>
                  </View>
                  <Text style={styles.dishRecipe}>{d.briefRecipe}</Text>
                </View>
              ))}

              <Text style={styles.subHeading}>Nguyên liệu đang có sẵn tại kệ</Text>
              {plan.ingredients?.map((ing) => (
                <View key={ing.productId} style={styles.ingRow}>
                  <Text style={[styles.ingName, { flex: 1 }]}>
                    {ing.productName} × {ing.quantity} {ing.unit}
                  </Text>
                  <Text style={styles.ingPrice}>{formatVnd(ing.lineTotal)}</Text>
                </View>
              ))}

              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>
                  Ước tính / Ngân sách ({formatVnd(plan.budget)})
                </Text>
                <Text style={styles.totalVal}>{formatVnd(plan.estimatedCost)}</Text>
              </View>

              <TouchableOpacity
                style={styles.oneTapBtn}
                onPress={() => applyAiCartProposal(plan.ingredients || [])}
              >
                <Ionicons name="bag-add-outline" size={17} color="#FFFFFF" />
                <Text style={styles.oneTapText}>Thêm tất cả vào giỏ (1 chạm)</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  aiBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.ink500,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceSoft,
    padding: 4,
    borderRadius: RADIUS.md,
  },
  segBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 9,
  },
  segBtnActive: {
    backgroundColor: COLORS.surface,
  },
  segText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink500,
  },
  segTextActive: {
    color: COLORS.ink900,
  },
  chatContent: {
    padding: 14,
    gap: 12,
    paddingBottom: 20,
  },
  promptChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  promptText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink700,
  },
  bubbleWrap: {
    flexDirection: 'row',
  },
  bubbleWrapUser: {
    justifyContent: 'flex-end',
  },
  bubbleWrapAi: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '88%',
    borderRadius: RADIUS.lg,
    padding: 12,
    gap: 6,
  },
  bubbleUser: {
    backgroundColor: COLORS.ink900,
    borderBottomRightRadius: 4,
  },
  bubbleAi: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderBottomLeftRadius: 4,
  },
  modelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  modelBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  traceCount: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.ink400,
  },
  bubbleText: {
    fontSize: 13,
    lineHeight: 19,
  },
  proposalCard: {
    marginTop: 6,
    backgroundColor: COLORS.emeraldSoft,
    borderWidth: 1,
    borderColor: COLORS.emeraldBorder,
    borderRadius: RADIUS.md,
    padding: 10,
    gap: 6,
  },
  proposalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  proposalTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#065F46',
  },
  proposalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  proposalItemName: {
    flex: 1,
    fontSize: 12,
    color: COLORS.ink800,
    fontWeight: '600',
  },
  proposalItemPrice: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.emerald,
  },
  proposalVoucher: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  proposalVoucherText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  proposalTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#A7F3D0',
  },
  proposalTotalLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink700,
  },
  proposalTotalVal: {
    fontSize: 14,
    fontWeight: '800',
    color: '#065F46',
  },
  applyProposalBtn: {
    marginTop: 4,
    height: 38,
    borderRadius: 10,
    backgroundColor: COLORS.emerald,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  applyProposalText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  loadingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
  },
  loadingText: {
    fontSize: 12,
    color: COLORS.ink500,
  },
  chatInputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  chatInput: {
    flex: 1,
    height: 42,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 14,
    fontSize: 13,
    color: COLORS.ink900,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mealContent: {
    padding: 14,
    gap: 14,
    paddingBottom: 32,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 10,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink700,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceSoft,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryBorder,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink600,
  },
  chipTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: COLORS.ink900,
    backgroundColor: COLORS.bg,
  },
  servingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceSoft,
    borderRadius: RADIUS.md,
    padding: 4,
    gap: 10,
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink900,
  },
  generateBtn: {
    height: 46,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  generateText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  resultCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.emeraldBorder,
    padding: 15,
    gap: 8,
  },
  resultHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  resultTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  resultSummary: {
    fontSize: 13,
    color: COLORS.ink600,
    lineHeight: 19,
  },
  subHeading: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.ink900,
    marginTop: 6,
  },
  dishBox: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dishTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  dishName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink900,
  },
  dishMeal: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  dishRecipe: {
    fontSize: 12,
    color: COLORS.ink600,
    marginTop: 3,
    lineHeight: 17,
  },
  ingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceSoft,
  },
  ingName: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ink900,
  },
  ingStock: {
    fontSize: 11,
    color: COLORS.ink400,
    marginTop: 1,
  },
  ingPrice: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.emerald,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
  },
  totalLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink600,
  },
  totalVal: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.primary,
  },
  oneTapBtn: {
    marginTop: 4,
    height: 46,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.ink900,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  oneTapText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});
