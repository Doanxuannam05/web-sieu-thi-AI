import React, { useEffect, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatDate, formatVnd } from '../services/api';
import { COLORS, RADIUS, SHADOWS } from '../theme/tokens';
import { BranchProductStockDto } from '../types/models';
import { ProductVisual } from './ProductVisual';

interface ProductDetailModalProps {
  product: BranchProductStockDto | null;
  onClose: () => void;
  onAddToCart: (product: BranchProductStockDto, qty: number) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  onClose,
  onAddToCart,
}) => {
  const [qty, setQty] = useState(1);

  useEffect(() => {
    setQty(1);
  }, [product?.productId]);

  if (!product) return null;

  const hasDiscount = product.effectivePrice < product.basePrice;
  const tags = product.nutritionTags
    ? product.nutritionTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  return (
    <Modal
      visible={!!product}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={[styles.sheet, SHADOWS.floating]}>
          <View style={styles.handle} />
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={20} color={COLORS.ink600} />
          </TouchableOpacity>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 16 }}
          >
            <ProductVisual
              imageUrl={product.imageUrl}
              categoryName={product.categoryName}
              unit={product.unit}
              hasNearExpiryBatch={product.hasNearExpiryBatch}
              height={165}
            />

            <View style={styles.metaRow}>
              <View style={styles.catChip}>
                <Text style={styles.catChipText}>{product.categoryName}</Text>
              </View>
              <Text style={styles.barcode}>EAN {product.barcode}</Text>
            </View>

            <Text style={styles.name}>{product.name}</Text>

            <View style={styles.priceRow}>
              <Text style={styles.price}>{formatVnd(product.effectivePrice)}</Text>
              <Text style={styles.unit}>/ {product.unit}</Text>
              {hasDiscount && (
                <Text style={styles.basePrice}>{formatVnd(product.basePrice)}</Text>
              )}
            </View>

            {product.hasNearExpiryBatch && (
              <View style={styles.fefoBanner}>
                <Ionicons name="time-outline" size={16} color="#B45309" />
                <Text style={styles.fefoText}>
                  Có lô hàng cận date ưu tiên xuất FEFO (HSD gần nhất:{' '}
                  {formatDate(product.nearestExpiryDate)}).
                </Text>
              </View>
            )}

            <View style={styles.stockRow}>
              <Ionicons
                name={product.totalStock > 0 ? 'checkmark-circle' : 'alert-circle'}
                size={16}
                color={product.totalStock > 0 ? COLORS.emerald : COLORS.danger}
              />
              <Text
                style={[
                  styles.stockText,
                  { color: product.totalStock > 0 ? COLORS.emerald : COLORS.danger },
                ]}
              >
                {product.totalStock > 0
                  ? `Còn ${product.totalStock} ${product.unit} tại chi nhánh`
                  : 'Tạm hết hàng tại chi nhánh'}
              </Text>
            </View>

            {!!product.description && (
              <Text style={styles.description}>{product.description}</Text>
            )}

            {tags.length > 0 && (
              <View style={styles.tagWrap}>
                {tags.map((tag) => (
                  <View key={tag} style={styles.tag}>
                    <Text style={styles.tagText}>#{tag}</Text>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>

          <View style={styles.footer}>
            <View style={styles.stepper}>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => setQty((q) => Math.max(1, q - 1))}
                disabled={qty <= 1}
              >
                <Ionicons name="remove" size={16} color={COLORS.ink800} />
              </TouchableOpacity>
              <Text style={styles.stepVal}>{qty}</Text>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() =>
                  setQty((q) => Math.min(Math.max(1, product.totalStock), q + 1))
                }
                disabled={qty >= product.totalStock}
              >
                <Ionicons name="add" size={16} color={COLORS.ink800} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[
                styles.addCta,
                product.totalStock <= 0 && styles.addCtaDisabled,
              ]}
              disabled={product.totalStock <= 0}
              onPress={() => {
                onAddToCart(product, qty);
                onClose();
              }}
            >
              <Ionicons name="bag-add-outline" size={18} color="#FFFFFF" />
              <Text style={styles.addCtaText}>
                {product.totalStock > 0
                  ? `Thêm • ${formatVnd(product.effectivePrice * qty)}`
                  : 'Hết hàng'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xxl,
    borderTopRightRadius: RADIUS.xxl,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 22,
    maxHeight: '88%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 8,
  },
  closeBtn: {
    position: 'absolute',
    top: 16,
    right: 18,
    zIndex: 10,
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  catChip: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  catChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  barcode: {
    fontSize: 11,
    color: COLORS.ink400,
    fontWeight: '600',
  },
  name: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.ink900,
    marginTop: 8,
    lineHeight: 25,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginTop: 8,
  },
  price: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.primary,
  },
  unit: {
    fontSize: 13,
    color: COLORS.ink500,
    fontWeight: '600',
  },
  basePrice: {
    fontSize: 13,
    color: COLORS.ink400,
    textDecorationLine: 'line-through',
    marginLeft: 4,
  },
  fefoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.amberSoft,
    borderWidth: 1,
    borderColor: COLORS.amberBorder,
    borderRadius: RADIUS.md,
    padding: 10,
    marginTop: 12,
  },
  fefoText: {
    flex: 1,
    fontSize: 12,
    color: '#92400E',
    fontWeight: '600',
    lineHeight: 17,
  },
  stockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
  },
  stockText: {
    fontSize: 13,
    fontWeight: '700',
  },
  description: {
    marginTop: 10,
    fontSize: 13,
    color: COLORS.ink600,
    lineHeight: 20,
  },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 12,
  },
  tag: {
    backgroundColor: COLORS.surfaceSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.ink600,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceSoft,
    borderRadius: RADIUS.md,
    padding: 4,
    gap: 8,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: {
    minWidth: 24,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink900,
  },
  addCta: {
    flex: 1,
    height: 46,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.ink900,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  addCtaDisabled: {
    backgroundColor: '#CBD5E1',
  },
  addCtaText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
