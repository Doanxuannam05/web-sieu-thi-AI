import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { resolveMediaUrl } from '../services/api';
import { COLORS, getCategoryStyle } from '../theme/tokens';

interface ProductVisualProps {
  imageUrl?: string | null;
  categoryName?: string | null;
  unit?: string;
  hasNearExpiryBatch?: boolean;
  height?: number;
  compact?: boolean;
}

export const ProductVisual: React.FC<ProductVisualProps> = ({
  imageUrl,
  categoryName,
  hasNearExpiryBatch,
  height = 104,
  compact = false,
}) => {
  const catStyle = getCategoryStyle(categoryName);
  const resolvedUri = resolveMediaUrl(imageUrl);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [resolvedUri]);

  return (
    <View style={[styles.wrap, { height, backgroundColor: catStyle.bg }]}>
      {resolvedUri && !imgError ? (
        <Image
          source={{
            uri: resolvedUri,
            headers: {
              'ngrok-skip-browser-warning': 'true',
              'bypass-tunnel-reminder': 'true',
            },
          }}
          style={styles.image}
          resizeMode="cover"
          onError={() => setImgError(true)}
        />
      ) : (
        <View style={styles.iconCenter}>
          <View style={[styles.iconHalo, { backgroundColor: '#FFFFFFB8' }]}>
            <Ionicons
              name={catStyle.icon}
              size={compact ? 22 : 30}
              color={catStyle.fg}
            />
          </View>
        </View>
      )}

      {hasNearExpiryBatch && !compact && (
        <View style={styles.nearBadge}>
          <Text style={styles.nearText}>Cận date</Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  iconCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconHalo: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nearBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: COLORS.amberSoft,
    borderColor: COLORS.amberBorder,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
  },
  nearText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#B45309',
  },
});
