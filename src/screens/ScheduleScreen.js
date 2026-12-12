import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS } from '../theme/colors';
import { USER_ROLES, WEEK_SCHEDULE } from '../models/gttmsData';
import { GttmsDayGrid } from '../components/GttmsComponents';

export function ScheduleScreen({
  role,
  selectedDayIndex,
  onSelectDay,
  onViewRouteClick,
  darkMode,
}) {
  const isDriver = role === USER_ROLES.DRIVER;
  const bg = darkMode ? COLORS.darkBg : COLORS.lightBg;
  const cardSurface = darkMode ? COLORS.darkCard : COLORS.lightCard;
  const textPrimary = darkMode ? COLORS.darkTextPrimary : COLORS.lightTextPrimary;
  const slateLabel = darkMode ? COLORS.darkTextSecondary : COLORS.slateLabel;

  const safeIdx = Math.max(0, Math.min(selectedDayIndex, WEEK_SCHEDULE.length - 1));
  const currentDay = WEEK_SCHEDULE[safeIdx];
  const comingUp = WEEK_SCHEDULE.filter((_, idx) => idx !== safeIdx);

  const renderRowCard = (day, highlighted) => {
    const rowBg = highlighted ? COLORS.brandBlue : cardSurface;
    const fg = highlighted ? '#FFFFFF' : COLORS.brandBlue;

    return (
      <View key={day.dayNumber} style={[styles.rowCard, { backgroundColor: rowBg }]}>
        <View style={styles.leftDayCol}>
          <Text style={[styles.rowNum, { color: fg }]}>{day.dayNumber}</Text>
          <Text style={[styles.rowShort, { color: fg }]}>{day.shortDay}</Text>
        </View>

        <View style={styles.midCol}>
          <Text style={[styles.rowTitle, { color: fg }]}>
            {isDriver ? day.driverRouteTitle : day.wasteOrRouteTitle}
          </Text>
          <Text style={[styles.rowTime, { color: fg }]}>{day.timeWindow}</Text>
        </View>

        <TouchableOpacity
          disabled={!isDriver}
          onPress={onViewRouteClick}
          style={styles.rightCol}
        >
          <Text
            style={[
              styles.rowRightText,
              {
                color: fg,
                textDecorationLine: isDriver ? 'underline' : 'none',
              },
            ]}
          >
            {isDriver ? 'View\nRoute' : day.truckLabel.replace(' ', '\n')}
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <ScrollView style={[styles.root, { backgroundColor: bg }]} contentContainerStyle={styles.content}>
      <Text style={[styles.pageTitle, { color: textPrimary }]}>
        {isDriver ? 'Schedule/Routes' : 'Schedule'}
      </Text>

      <GttmsDayGrid
        days={WEEK_SCHEDULE}
        selectedIndex={safeIdx}
        onSelectDay={onSelectDay}
        darkMode={darkMode}
      />

      <Text style={[styles.sectionLabel, { color: slateLabel }]}>CURRENT</Text>
      {renderRowCard(currentDay, true)}

      <Text style={[styles.sectionLabel, { color: slateLabel, marginTop: 18 }]}>COMING UP</Text>
      <View style={styles.upcomingList}>
        {comingUp.map((day) => renderRowCard(day, false))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: {
    paddingHorizontal: 18,
    paddingTop: 28,
    paddingBottom: 24,
  },
  pageTitle: {
    fontSize: 32,
    fontWeight: '800',
    marginBottom: 20,
    paddingHorizontal: 6,
  },
  sectionLabel: {
    marginTop: 24,
    marginBottom: 8,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  upcomingList: {
    gap: 8,
  },
  rowCard: {
    height: 68,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: COLORS.brandBlue,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  leftDayCol: {
    width: 44,
    alignItems: 'center',
  },
  rowNum: {
    fontSize: 22,
    fontWeight: '800',
  },
  rowShort: {
    fontSize: 13,
    fontWeight: '800',
  },
  midCol: {
    flex: 1,
    alignItems: 'center',
  },
  rowTitle: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  rowTime: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  rightCol: {
    width: 58,
    alignItems: 'center',
  },
  rowRightText: {
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
});
