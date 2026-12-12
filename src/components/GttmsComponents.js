import React from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import { COLORS } from '../theme/colors';
import { MAIN_TABS } from '../models/gttmsData';

export function GttmsInputField({
  value,
  onChangeText,
  placeholder,
  prefix = null,
  secureTextEntry = false,
  keyboardType = 'default',
  maxLength,
}) {
  return (
    <View style={styles.pillInput}>
      {prefix ? <Text style={styles.prefixText}>{prefix}</Text> : null}
      <TextInput
        style={styles.textInput}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={COLORS.lightPlaceholder}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        maxLength={maxLength}
        autoCapitalize="none"
      />
    </View>
  );
}

export function GttmsAuthOutlinedButton({ text, onPress }) {
  return (
    <TouchableOpacity style={styles.authOutlinedBtn} onPress={onPress} activeOpacity={0.85}>
      <Text style={styles.authOutlinedBtnText}>{text}</Text>
    </TouchableOpacity>
  );
}

export function GttmsPrimaryButton({ text, onPress, trailingPlay = false, style }) {
  return (
    <TouchableOpacity style={[styles.primaryBtn, style]} onPress={onPress} activeOpacity={0.85}>
      <Text style={styles.primaryBtnText}>{text}</Text>
      {trailingPlay ? <Ionicons name="play" size={16} color="#FFFFFF" /> : null}
    </TouchableOpacity>
  );
}

export function GttmsOutlinedActionButton({ text, onPress, darkMode = false, style }) {
  return (
    <TouchableOpacity
      style={[
        styles.outlinedActionBtn,
        { backgroundColor: darkMode ? COLORS.darkCard : COLORS.lightCard },
        style,
      ]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <Text style={styles.outlinedActionText}>{text}</Text>
    </TouchableOpacity>
  );
}

export function GttmsToggleSwitch({ checked, onValueChange, disabled = false }) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      disabled={disabled}
      onPress={() => onValueChange(!checked)}
      style={[
        styles.toggleTrack,
        {
          backgroundColor: checked ? COLORS.toggleOnTrack : COLORS.handleGrey,
          justifyContent: checked ? 'flex-end' : 'flex-start',
        },
      ]}
    >
      <View style={styles.toggleThumb} />
    </TouchableOpacity>
  );
}

export function GttmsDayGrid({ days, selectedIndex, onSelectDay, darkMode }) {
  const topRow = days.slice(0, 4);
  const bottomRow = days.slice(4);

  const renderCard = (day, idx) => {
    const selected = idx === selectedIndex;
    const bg = selected ? COLORS.brandBlue : darkMode ? COLORS.darkCard : COLORS.lightCard;
    const fg = selected ? '#FFFFFF' : COLORS.brandBlue;
    return (
      <TouchableOpacity
        key={day.dayNumber}
        style={[styles.dayCard, { backgroundColor: bg }]}
        onPress={() => onSelectDay(idx)}
        activeOpacity={0.85}
      >
        <Text style={[styles.dayNum, { color: fg }]}>{day.dayNumber}</Text>
        <Text style={[styles.dayShort, { color: fg }]}>{day.shortDay}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.dayGrid}>
      <View style={styles.dayRow}>{topRow.map((d, i) => renderCard(d, i))}</View>
      <View style={styles.dayRow}>{bottomRow.map((d, i) => renderCard(d, i + 4))}</View>
    </View>
  );
}

export function GttmsBottomNavBar({ activeTab, onTabSelected, darkMode }) {
  const surface = darkMode ? COLORS.darkCard : COLORS.lightCard;
  const textColor = darkMode ? COLORS.darkTextPrimary : COLORS.lightTextPrimary;

  const tabs = [
    { key: MAIN_TABS.MAP, label: 'Map', icon: 'map-outline', activeIcon: 'map' },
    { key: MAIN_TABS.SCHEDULE, label: 'Schedule', icon: 'calendar-outline', activeIcon: 'calendar' },
    { key: MAIN_TABS.SETTINGS, label: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
  ];

  return (
    <View style={[styles.bottomBar, { backgroundColor: surface }]}>
      <View style={styles.indicatorTrack}>
        {tabs.map((t) => (
          <View
            key={t.key}
            style={[
              styles.indicatorSeg,
              { backgroundColor: t.key === activeTab ? COLORS.brandBlue : 'transparent' },
            ]}
          />
        ))}
      </View>
      <View style={styles.tabRow}>
        {tabs.map((t) => {
          const selected = t.key === activeTab;
          return (
            <TouchableOpacity
              key={t.key}
              style={[styles.tabBtn, { opacity: selected ? 1 : 0.55 }]}
              onPress={() => onTabSelected(t.key)}
              activeOpacity={0.8}
            >
              <Ionicons
                name={selected ? t.activeIcon : t.icon}
                size={28}
                color={selected ? COLORS.brandBlue : textColor}
              />
              <Text
                style={[
                  styles.tabLabel,
                  { color: selected ? COLORS.brandBlue : textColor },
                ]}
              >
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export function RouteOverlaySvg() {
  return (
    <Svg width={290} height={395} viewBox="0 0 339 462.694">
      <Path
        d="M16.988,20.633 L30.118,11.719 L131.372,160.186 L118.242,169.100 Z"
        fill="#1113A2"
        fillOpacity={0.55}
      />
      <Path
        d="M118.643,169.023 L131.630,159.902 L235.239,306.742 L222.253,315.863 Z"
        fill="#1113A2"
        fillOpacity={0.55}
      />
      <Path
        d="M222.403,315.854 L235.390,306.733 L338.999,453.573 L326.013,462.694 Z"
        fill="#1113A2"
        fillOpacity={0.55}
      />
      <Path
        d="M212.787 315.076L211 312.459L214.353 310.169L226.924 309.483C226.988 309.479 227.051 309.469 227.112 309.455L230.299 314.121L212.787 315.076ZM234.639 320.535C234.479 320.426 234.277 320.367 234.051 320.379L217.042 321.307L214.061 316.941L230.393 316.05C230.751 316.03 231.079 315.837 231.284 315.563L234.666 320.516L234.639 320.535ZM226.516 326.082C226.497 326.082 226.479 326.078 226.459 326.079L220.523 326.404L218.315 323.171L231.862 322.431L226.516 326.082ZM222.279 328.975L221.796 328.268L223.448 328.177L222.279 328.975ZM217.432 308.067L223.387 304L225.851 307.609L217.432 308.067Z"
        fill="#FE9934"
      />
      <Path
        d="M1.78678 11.0758L0 8.45946L3.35316 6.16948L15.9238 5.48283C15.9877 5.47932 16.0505 5.46868 16.1122 5.45467L19.299 10.1212L1.78678 11.0758ZM23.6386 16.5349C23.4792 16.4262 23.2772 16.3666 23.0511 16.379L6.04207 17.3067L3.06072 12.9412L19.3931 12.0495C19.7508 12.03 20.079 11.8375 20.284 11.5634L23.6663 16.516L23.6386 16.5349ZM15.5165 22.0817C15.4974 22.0817 15.4786 22.0783 15.4592 22.0794L9.52302 22.4038L7.31499 19.1706L20.8622 18.431L15.5165 22.0817ZM11.2793 24.9754L10.796 24.2677L12.4482 24.1771L11.2793 24.9754ZM6.43177 4.067L12.387 0L14.8514 3.60864L6.43177 4.067Z"
        fill="#FE9934"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  pillInput: {
    width: '100%',
    height: 62,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  prefixText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginRight: 8,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: '#0F172A',
  },
  authOutlinedBtn: {
    width: '100%',
    height: 62,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: COLORS.brandBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authOutlinedBtnText: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.6,
  },
  primaryBtn: {
    height: 46,
    borderRadius: 7,
    backgroundColor: COLORS.brandBlue,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  outlinedActionBtn: {
    height: 46,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: COLORS.brandBlue,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  outlinedActionText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.brandBlue,
  },
  toggleTrack: {
    width: 75,
    height: 35,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 5,
  },
  toggleThumb: {
    width: 31,
    height: 29,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.switchThumbBorder,
  },
  dayGrid: {
    width: '100%',
    alignItems: 'center',
    gap: 14,
  },
  dayRow: {
    flexDirection: 'row',
    gap: 18,
  },
  dayCard: {
    width: 64,
    height: 64,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: COLORS.brandBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNum: {
    fontSize: 22,
    fontWeight: '800',
  },
  dayShort: {
    fontSize: 14,
    fontWeight: '800',
  },
  bottomBar: {
    width: '100%',
  },
  indicatorTrack: {
    width: '100%',
    height: 3,
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(188,188,188,0.4)',
  },
  indicatorSeg: {
    flex: 1,
    height: 3,
  },
  tabRow: {
    height: 76,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tabBtn: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tabLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
});
