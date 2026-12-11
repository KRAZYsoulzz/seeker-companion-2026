import React, { useState, useMemo } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { carriers, carrierBillables, BillableStatus } from '../data/carriers';
import { PrivacyDataButton } from '../components/AboutSheet';

function summarizeCarrier(rules: Record<string, BillableStatus> | undefined) {
  if (!rules) return { yes: 0, total: 0, notes: 0 };
  const vals = Object.values(rules);
  let yes = 0;
  let notes = 0;
  for (const v of vals) {
    if (v === true) yes++;
    else if (typeof v === 'string') {
      yes++;
      notes++;
    }
  }
  return { yes, total: vals.length, notes };
}

export default function BillablesScreen() {
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return carriers;
    return carriers.filter((c) => c.name.toLowerCase().includes(q));
  }, [search]);

  return (
    <SafeAreaView style={s.container} edges={['top', 'left', 'right']}>
      {/* Compact Header */}
      <View style={s.header}>
        <PrivacyDataButton />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={s.headerLabel}>REFERENCE · {filtered.length} CARRIERS</Text>
          <Text style={s.headerTitle} accessibilityRole="header">Carrier Rules</Text>
        </View>
        <View style={{ width: 38 }} />
      </View>

      {/* Compact Search Bar */}
      <View style={s.searchWrap}>
        <LinearGradient colors={['#17191E', '#20242C']} style={s.searchInner} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
          <Ionicons name="search" size={18} color="#8E9BAE" />
          <TextInput
            style={s.searchInput}
            placeholder="Search carriers..."
            placeholderTextColor="#8E9BAE"
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            accessibilityLabel="Search carriers"
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel="Clear carrier search">
              <Ionicons name="close-circle" size={18} color="#8E9BAE" />
            </TouchableOpacity>
          )}
        </LinearGradient>
      </View>

      {/* Compact Carrier List */}
      <ScrollView
        style={s.list}
        contentContainerStyle={{ paddingBottom: 135 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {filtered.length === 0 ? (
          <View style={s.emptyState}>
            <Ionicons name="search-outline" size={36} color="#3A404D" />
            <Text style={s.emptyText} maxFontSizeMultiplier={1.6}>No carriers match “{search}”</Text>
          </View>
        ) : (
          filtered.map((carrier) => {
            const rules = carrierBillables[carrier.id];
            const isExpanded = expandedId === carrier.id;
            const stats = summarizeCarrier(rules as unknown as Record<string, BillableStatus>);

            return (
              <View key={carrier.id} style={[s.cardOuter, isExpanded && s.cardOuterExpanded]}>
                <TouchableOpacity
                  onPress={() => setExpandedId(isExpanded ? null : carrier.id)}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel={`${carrier.name}, ${stats.yes} of ${stats.total} billable`}
                  accessibilityState={{ expanded: isExpanded }}
                >
                  <LinearGradient
                    colors={isExpanded ? ['#252A34', '#1E222A'] : ['#242830', '#1B1E25']}
                    style={[s.cardHeader, isExpanded && s.cardHeaderExpanded]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 0, y: 1 }}
                  >
                    <Text style={[s.carrierName, isExpanded && s.carrierNameActive]} numberOfLines={2}>
                      {carrier.name}
                    </Text>

                    <View style={s.headerRight}>
                      {stats.notes > 0 && (
                        <View style={s.noteDotPill}>
                          <Ionicons name="information-circle" size={12} color="#E2C275" />
                          <Text style={s.noteDotText}>{stats.notes}</Text>
                        </View>
                      )}
                      <View style={[s.countPill, stats.yes === stats.total && s.countPillFull]}>
                        <Text style={[s.countText, stats.yes === stats.total && s.countTextFull]}>
                          {stats.yes}/{stats.total}
                        </Text>
                      </View>
                      <Ionicons
                        name={isExpanded ? 'chevron-up' : 'chevron-down'}
                        size={16}
                        color={isExpanded ? '#E2C275' : '#8E9BAE'}
                      />
                    </View>
                  </LinearGradient>
                </TouchableOpacity>

                {isExpanded && rules && (
                  <View style={s.rulesBox}>
                    {Object.entries(rules).map(([key, val], idx, arr) => {
                      const isLast = idx === arr.length - 1;
                      const isLongText = typeof val === 'string' && val.length > 16;

                      return (
                        <View key={key} style={[s.ruleRowWrap, isLast && s.ruleRowLast]}>
                          <View style={s.ruleRow}>
                            <Text style={[s.ruleKey, val === false && s.ruleKeyMuted]}>{key}</Text>

                            {val === true ? (
                              <View style={[s.pill, s.pillYes]}>
                                <Ionicons name="checkmark" size={12} color="#4ADE80" style={{ marginRight: 3 }} />
                                <Text style={[s.pillText, s.pillTextYes]}>YES</Text>
                              </View>
                            ) : val === false ? (
                              <View style={[s.pill, s.pillNo]}>
                                <Ionicons name="close" size={12} color="#F87171" style={{ marginRight: 3 }} />
                                <Text style={[s.pillText, s.pillTextNo]}>NO</Text>
                              </View>
                            ) : isLongText ? (
                              <View style={[s.pill, s.pillInfo]}>
                                <Ionicons name="alert-circle-outline" size={12} color="#E2C275" style={{ marginRight: 3 }} />
                                <Text style={[s.pillText, s.pillTextInfo]}>SPECIAL</Text>
                              </View>
                            ) : (
                              <View style={[s.pill, s.pillInfo]}>
                                <Text style={[s.pillText, s.pillTextInfo]}>{String(val)}</Text>
                              </View>
                            )}
                          </View>

                          {isLongText && (
                            <View style={s.calloutBox}>
                              <Text style={s.calloutText}>{String(val)}</Text>
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#13151A' },

  header: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 10, flexDirection: 'row', alignItems: 'center' },
  headerLabel: { color: '#8E9BAE', fontSize: 11, fontWeight: '700', letterSpacing: 1.4, marginBottom: 2 },
  headerTitle: { color: '#FFFFFF', fontSize: 23, fontWeight: '800', letterSpacing: -0.4 },

  searchWrap: { marginHorizontal: 18, marginBottom: 12, borderRadius: 14 },
  searchInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#2A2F3A',
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '500',
    paddingVertical: 11,
    marginLeft: 10,
  },

  list: { flex: 1, paddingHorizontal: 18 },

  emptyState: { alignItems: 'center', justifyContent: 'center', paddingTop: 64, gap: 10 },
  emptyText: { color: '#A0ADC0', fontSize: 15, fontWeight: '600', textAlign: 'center' },

  cardOuter: {
    borderRadius: 15,
    marginBottom: 8,
    backgroundColor: '#181B21',
    borderWidth: 1,
    borderColor: '#262B35',
    overflow: 'hidden',
  },
  cardOuterExpanded: {
    borderColor: '#4A3F23',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  cardHeaderExpanded: {
    borderBottomWidth: 1,
    borderBottomColor: '#2A2F3A',
  },
  carrierName: {
    color: '#F1F5F9',
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
    marginRight: 10,
    lineHeight: 20,
  },
  carrierNameActive: { color: '#E2C275' },

  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  noteDotPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#292313',
    borderWidth: 1,
    borderColor: '#52431B',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    gap: 3,
  },
  noteDotText: { color: '#E2C275', fontSize: 11, fontWeight: '800' },

  countPill: {
    backgroundColor: '#14171D',
    borderWidth: 1,
    borderColor: '#2C323E',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  countPillFull: {
    backgroundColor: '#132A1F',
    borderColor: '#214D36',
  },
  countText: { color: '#94A3B8', fontSize: 11, fontWeight: '700' },
  countTextFull: { color: '#4ADE80' },

  rulesBox: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    backgroundColor: '#161920',
  },
  ruleRowWrap: {
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#222630',
  },
  ruleRowLast: { borderBottomWidth: 0 },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  ruleKey: {
    color: '#E2E8F0',
    fontSize: 13.5,
    fontWeight: '600',
    flex: 1,
    lineHeight: 18,
  },
  ruleKeyMuted: {
    color: '#8E9BAE',
  },

  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  pillYes: { backgroundColor: '#132E20', borderColor: '#21543A' },
  pillNo: { backgroundColor: '#2D1518', borderColor: '#572228' },
  pillInfo: { backgroundColor: '#2B2312', borderColor: '#5C4A1E' },

  pillText: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.3 },
  pillTextYes: { color: '#4ADE80' },
  pillTextNo: { color: '#F87171' },
  pillTextInfo: { color: '#E2C275' },

  calloutBox: {
    marginTop: 7,
    backgroundColor: '#1E222B',
    borderLeftWidth: 3,
    borderLeftColor: '#E2C275',
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  calloutText: {
    color: '#F1F5F9',
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 19,
  },
});
