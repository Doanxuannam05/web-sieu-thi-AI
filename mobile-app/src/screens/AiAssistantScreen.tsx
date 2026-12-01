import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
} from 'react-native';
import { api, formatVnd } from '../services/api';
import { useApp } from '../context/AppContext';

const GOALS = ['Eat Clean', 'Gia đình có trẻ nhỏ', 'Nấu ăn nhanh', 'Tiết kiệm'];

export const AiAssistantScreen: React.FC = () => {
  const { branchId, addToCart } = useApp();
  const [budget, setBudget] = useState('200000');
  const [servings, setServings] = useState('2');
  const [dietGoal, setDietGoal] = useState('Eat Clean');
  const [extraPrompt, setExtraPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [plan, setPlan] = useState<any>(null);

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const { data } = await api.post('/ai/meal-plan', {
        branchId,
        budget: Number(budget) || 200000,
        servings: Number(servings) || 2,
        dietGoal,
        extraPrompt,
      });
      setPlan(data);
    } catch (err: any) {
      Alert.alert('Lỗi AI', err.response?.data?.error || 'Không thể tạo thực đơn lúc này.');
    } finally {
      setLoading(false);
    }
  };

  const handleAddAllToCart = () => {
    if (!plan?.ingredients?.length) return;
    for (const ing of plan.ingredients) {
      addToCart(
        {
          productId: ing.productId,
          name: ing.productName,
          unit: ing.unit,
          price: ing.unitPrice,
          stock: ing.stockAvailable,
        },
        ing.quantity
      );
    }
    Alert.alert('Đã thêm vào giỏ!', `Đã thêm ${plan.ingredients.length} nguyên liệu từ thực đơn AI vào giỏ hàng.`);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 30 }}>
      <Text style={styles.title}>🤖 AI Trợ lý đi chợ & Lên thực đơn</Text>
      <Text style={styles.subtitle}>
        Đọc trực tiếp tồn kho thực tế tại chi nhánh bạn chọn, gợi ý món ăn theo ngân sách và thêm toàn bộ nguyên liệu chỉ với 1 chạm.
      </Text>

      <View style={styles.card}>
        <Text style={styles.label}>Ngân sách tối đa (VND)</Text>
        <TextInput
          style={styles.input}
          keyboardType="numeric"
          value={budget}
          onChangeText={setBudget}
        />

        <Text style={styles.label}>Số người ăn</Text>
        <TextInput
          style={styles.input}
          keyboardType="numeric"
          value={servings}
          onChangeText={setServings}
        />

        <Text style={styles.label}>Mục tiêu dinh dưỡng</Text>
        <View style={styles.goalWrap}>
          {GOALS.map((g) => (
            <TouchableOpacity
              key={g}
              onPress={() => setDietGoal(g)}
              style={[styles.goalPill, dietGoal === g && styles.goalPillActive]}
            >
              <Text style={[styles.goalText, dietGoal === g && styles.goalTextActive]}>{g}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>Ghi chú thêm (tùy chọn)</Text>
        <TextInput
          style={styles.input}
          placeholder="VD: Không ăn cay, ưu tiên món luộc..."
          value={extraPrompt}
          onChangeText={setExtraPrompt}
        />

        <TouchableOpacity style={styles.btn} onPress={handleGenerate} disabled={loading}>
          <Text style={styles.btnText}>
            {loading ? 'AI đang đọc tồn kho & lên thực đơn...' : '✨ Lên thực đơn bằng AI'}
          </Text>
        </TouchableOpacity>
      </View>

      {plan && (
        <View style={styles.resultCard}>
          <Text style={styles.resultTitle}>Thực đơn đề xuất ({plan.modelUsed})</Text>
          <Text style={styles.resultSummary}>{plan.summary}</Text>

          <Text style={styles.subHeading}>🍽️ Gợi ý món ăn:</Text>
          {plan.dishes?.map((d: any, idx: number) => (
            <View key={idx} style={styles.dishBox}>
              <Text style={styles.dishName}>
                {d.dishName} ({d.mealTime})
              </Text>
              <Text style={styles.dishRecipe}>{d.briefRecipe}</Text>
            </View>
          ))}

          <Text style={styles.subHeading}>🥬 Nguyên liệu đang có sẵn tại chi nhánh:</Text>
          {plan.ingredients?.map((ing: any) => (
            <View key={ing.productId} style={styles.ingRow}>
              <Text style={{ flex: 1, fontSize: 13, color: '#0f172a' }}>
                {ing.productName} × {ing.quantity} {ing.unit}
              </Text>
              <Text style={{ fontWeight: '700', color: '#059669' }}>{formatVnd(ing.lineTotal)}</Text>
            </View>
          ))}

          <View style={styles.totalRow}>
            <Text style={{ fontWeight: '700', color: '#334155' }}>Tổng chi phí ước tính</Text>
            <Text style={{ fontSize: 17, fontWeight: '800', color: '#059669' }}>
              {formatVnd(plan.estimatedCost)}
            </Text>
          </View>

          <TouchableOpacity style={styles.oneTapBtn} onPress={handleAddAllToCart}>
            <Text style={styles.btnText}>🛒 Thêm tất cả vào giỏ hàng (1 chạm)</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 14, backgroundColor: '#f8fafc' },
  title: { fontSize: 20, fontWeight: '800', color: '#065f46' },
  subtitle: { fontSize: 12, color: '#64748b', marginTop: 4, marginBottom: 14 },
  card: { backgroundColor: '#fff', padding: 14, borderRadius: 16, borderWidth: 1, borderColor: '#e2e8f0' },
  label: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6, marginTop: 6 },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 10, fontSize: 14, marginBottom: 6 },
  goalWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  goalPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, backgroundColor: '#f1f5f9' },
  goalPillActive: { backgroundColor: '#059669' },
  goalText: { fontSize: 12, color: '#334155' },
  goalTextActive: { color: '#fff', fontWeight: '700' },
  btn: { backgroundColor: '#059669', borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 10 },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  resultCard: { backgroundColor: '#ecfdf5', padding: 15, borderRadius: 16, borderWidth: 1, borderColor: '#a7f3d0', marginTop: 16 },
  resultTitle: { fontSize: 16, fontWeight: '800', color: '#065f46' },
  resultSummary: { fontSize: 13, color: '#047857', marginTop: 4 },
  subHeading: { fontSize: 14, fontWeight: '700', color: '#0f172a', marginTop: 12, marginBottom: 6 },
  dishBox: { backgroundColor: '#fff', padding: 10, borderRadius: 10, marginBottom: 6 },
  dishName: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  dishRecipe: { fontSize: 12, color: '#475569', marginTop: 2 },
  ingRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#d1fae5' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, marginBottom: 10 },
  oneTapBtn: { backgroundColor: '#0f172a', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
});
