import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { COLORS } from '../theme/colors';
import { USER_ROLES } from '../models/gttmsData';
import { gttmsApi } from '../services/apiClient';

const ROUTE_ID = 2;

const ISSUE_OPTIONS = [
  'The truck arrived late contrary to the established schedule.',
  'The garbage truck did not arrive.',
  'The garbage truck skipped our collection area.',
  'The garbage was not collected properly.',
  'The garbage truck collected the wrong waste type.',
  'Other',
];

const getLocalDateString = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

const formatDate = (dateString) => {
  if (!dateString) return 'Date unavailable';

  const date = new Date(`${dateString}T12:00:00`);

  return date.toLocaleDateString('en-PH', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
};

const formatTime = (time) => {
  if (!time) return '--:--';

  const [hours, minutes] = time.split(':');
  const date = new Date();

  date.setHours(Number(hours), Number(minutes), 0, 0);

  return date.toLocaleTimeString('en-PH', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

const sortSchedules = (a, b) => {
  const dateComparison = (a.collection_date || '').localeCompare(
    b.collection_date || ''
  );

  if (dateComparison !== 0) return dateComparison;

  return (a.start_time || '').localeCompare(b.start_time || '');
};

export function ScheduleScreen({
  role,
  darkMode,
  onViewRouteClick,
}) {
  const isDriver = role === USER_ROLES.DRIVER;
  const isResident = role === USER_ROLES.RESIDENT;

  const [loading, setLoading] = useState(true);
  const [schedules, setSchedules] = useState([]);
  const [truck, setTruck] = useState(null);
  const [loadError, setLoadError] = useState('');

  const [selectedUpcoming, setSelectedUpcoming] = useState(null);
  const [showUpcomingOptions, setShowUpcomingOptions] = useState(false);

  const [selectedIssue, setSelectedIssue] = useState('');
  const [comment, setComment] = useState('');
  const [showIssueOptions, setShowIssueOptions] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const bg = darkMode ? COLORS.darkBg : COLORS.lightBg;
  const cardSurface = darkMode ? COLORS.darkCard : COLORS.lightCard;

  const textPrimary = darkMode
    ? COLORS.darkTextPrimary
    : COLORS.lightTextPrimary;

  const textSecondary = darkMode
    ? COLORS.darkTextSecondary
    : COLORS.slateLabel;

  const today = new Date();
  const todayString = getLocalDateString(today);

  const currentDateDisplay = today.toLocaleDateString('en-PH', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  // Today's collection.
  const todaySchedules = schedules
    .filter((schedule) => (
      schedule.collection_date === todayString &&
      schedule.status?.toLowerCase() !== 'cancelled'
    ))
    .sort(sortSchedules);

  // Future collections.
  const upcomingSchedules = schedules
    .filter((schedule) => (
      schedule.collection_date &&
      schedule.collection_date > todayString &&
      schedule.status?.toLowerCase() !== 'cancelled'
    ))
    .sort(sortSchedules);

  const currentSchedule = todaySchedules[0] || null;

  const selectedUpcomingSchedule =
    upcomingSchedules.find(
      (item) => item.schedule_id === selectedUpcoming
    ) || upcomingSchedules[0] || null;

  const loadSchedule = async () => {
    setLoading(true);
    setLoadError('');

    try {
      const result = await gttmsApi.getRouteData(ROUTE_ID);

      if (!result.connected) {
        throw new Error(result.error || 'Unable to load schedule.');
      }

      const loadedSchedules = result.data.schedules || [];

      console.log('GTTMS ALL SCHEDULES:', loadedSchedules);

      setSchedules(loadedSchedules);
      setTruck(result.data.assignedTruck?.truck || null);

      const futureSchedules = loadedSchedules
        .filter((schedule) => (
          schedule.collection_date &&
          schedule.collection_date > getLocalDateString(new Date()) &&
          schedule.status?.toLowerCase() !== 'cancelled'
        ))
        .sort(sortSchedules);

      setSelectedUpcoming(
        futureSchedules[0]?.schedule_id || null
      );
    } catch (error) {
      console.error('Schedule loading error:', error);
      setLoadError(error.message || 'Unable to load schedule.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSchedule();
  }, []);

  const handleSelectIssue = (option) => {
    setSelectedIssue(option);

    if (option !== 'Other') {
      setComment('');
    }

    setShowIssueOptions(false);
  };

  const handleSubmitReport = async () => {
    if (!selectedIssue) {
      Alert.alert(
        'Select an issue',
        'Please choose the issue you want to report.'
      );
      return;
    }

    if (selectedIssue === 'Other' && !comment.trim()) {
      Alert.alert(
        'Add a comment',
        'Please describe the issue before submitting.'
      );
      return;
    }

    setSubmitting(true);

    try {
      await gttmsApi.submitComplaint({
        issueType: selectedIssue,
        comments: selectedIssue === 'Other' ? comment.trim() : '',
        scheduleId: currentSchedule?.schedule_id || null,
      });

      Alert.alert(
        'Report submitted',
        'Your complaint has been successfully sent.'
      );

      setSelectedIssue('');
      setComment('');
      setShowIssueOptions(false);
    } catch (error) {
      console.error('Complaint submission error:', error);

      Alert.alert(
        'Submission failed',
        error.message || 'Unable to submit your report. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const getTruckLabel = (schedule) => {
    if (schedule?.truck_id) {
      return `TRUCK ${schedule.truck_id}`;
    }

    return truck?.plate_number || 'NOT ASSIGNED';
  };

  const renderScheduleDetails = (schedule) => (
    <>
      <View style={styles.scheduleTop}>
        <View style={styles.numberCircle}>
          <Text style={styles.numberText}>1</Text>
        </View>

        <View style={styles.scheduleMain}>
          <Text
            style={[
              styles.wasteType,
              { color: textPrimary },
            ]}
          >
            {schedule.waste_type?.toUpperCase() || 'COLLECTION'}
          </Text>

          <Text
            style={[
              styles.scheduleTime,
              { color: textSecondary },
            ]}
          >
            {formatTime(schedule.start_time)} - {formatTime(schedule.end_time)}
          </Text>
        </View>

        <View style={styles.truckBadge}>
          <Text style={styles.truckBadgeText}>
            {getTruckLabel(schedule)}
          </Text>
        </View>
      </View>

      <View style={styles.scheduleDivider} />

      <View style={styles.scheduleBottom}>
        <Text style={styles.dayText}>
          {schedule.collection_date
            ? formatDate(schedule.collection_date)
            : 'Date unavailable'}
        </Text>

        {isDriver && (
          <TouchableOpacity onPress={onViewRouteClick}>
            <Text style={styles.viewRouteText}>View Route</Text>
          </TouchableOpacity>
        )}
      </View>
    </>
  );

  return (
    <View style={[styles.root, { backgroundColor: bg }]}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.pageTitle, { color: textPrimary }]}>
          Schedule
        </Text>

        {/* CURRENT COLLECTION */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionLabel, { color: textSecondary }]}>
            CURRENT COLLECTION
          </Text>

          <View style={styles.todayBadge}>
            <Text style={styles.todayBadgeText}>TODAY</Text>
          </View>
        </View>

        <Text style={[styles.currentDate, { color: textPrimary }]}>
          {currentDateDisplay}
        </Text>

        {loading ? (
          <View
            style={[
              styles.messageCard,
              { backgroundColor: cardSurface },
            ]}
          >
            <ActivityIndicator
              size="large"
              color={COLORS.brandBlue}
            />

            <Text style={[styles.messageText, { color: textSecondary }]}>
              Loading today's collection...
            </Text>
          </View>
        ) : loadError ? (
          <View
            style={[
              styles.messageCard,
              { backgroundColor: cardSurface },
            ]}
          >
            <Text style={styles.errorTitle}>
              Unable to load schedule
            </Text>

            <Text style={[styles.messageText, { color: textSecondary }]}>
              {loadError}
            </Text>

            <TouchableOpacity
              style={styles.retryButton}
              onPress={loadSchedule}
            >
              <Text style={styles.retryButtonText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : currentSchedule ? (
          <View
            style={[
              styles.scheduleCard,
              { backgroundColor: cardSurface },
            ]}
          >
            {renderScheduleDetails(currentSchedule)}
          </View>
        ) : (
          <View
            style={[
              styles.messageCard,
              { backgroundColor: cardSurface },
            ]}
          >
            <Text style={styles.noScheduleIcon}>📅</Text>

            <Text
              style={[
                styles.noScheduleTitle,
                { color: textPrimary },
              ]}
            >
              No collection scheduled today
            </Text>

            <Text style={[styles.messageText, { color: textSecondary }]}>
              There is no garbage collection assigned for today.
              Please check the upcoming collection below.
            </Text>
          </View>
        )}

        {/* UPCOMING COLLECTION */}
        <View style={styles.upcomingSection}>
          <Text style={[styles.sectionLabel, { color: textSecondary }]}>
            UPCOMING COLLECTION
          </Text>

          {loading ? (
            <View
              style={[
                styles.messageCard,
                { backgroundColor: cardSurface },
              ]}
            >
              <ActivityIndicator color={COLORS.brandBlue} />
            </View>
          ) : loadError ? null : upcomingSchedules.length > 0 ? (
            <View
              style={[
                styles.scheduleCard,
                { backgroundColor: cardSurface },
              ]}
            >
              {/* SELECTED COLLECTION DETAILS */}
              {selectedUpcomingSchedule &&
                renderScheduleDetails(selectedUpcomingSchedule)}

              {/* DROPDOWN INSIDE THE SAME CARD */}
              <View style={styles.scheduleDivider} />

              <TouchableOpacity
                activeOpacity={0.8}
                style={styles.dropdownButton}
                onPress={() => setShowUpcomingOptions(true)}
              >
                <Text
                  style={[
                    styles.dropdownDate,
                    { color: textPrimary },
                  ]}
                >
                  {selectedUpcomingSchedule?.waste_type?.toUpperCase() ||
                    'SELECT COLLECTION'}
                </Text>

                <Text style={styles.dropdownArrow}>▼</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View
              style={[
                styles.messageCard,
                { backgroundColor: cardSurface },
              ]}
            >
              <Text
                style={[
                  styles.noScheduleTitle,
                  { color: textPrimary },
                ]}
              >
                No upcoming collections
              </Text>

              <Text style={[styles.messageText, { color: textSecondary }]}>
                There are currently no future collection schedules available.
              </Text>
            </View>
          )}
        </View>

        {/* REPORT AN ISSUE - RESIDENTS ONLY */}
        {isResident && (
          <View style={styles.reportSection}>
            <Text style={[styles.reportTitle, { color: textPrimary }]}>
              Report an Issue
            </Text>

            <Text style={[styles.reportDescription, { color: textSecondary }]}>
              Let us know if you experience a problem with the garbage
              collection service.
            </Text>

            <Text style={[styles.fieldLabel, { color: textPrimary }]}>
              Select an issue
            </Text>

            <TouchableOpacity
              activeOpacity={0.8}
              style={[
                styles.issueSelector,
                {
                  backgroundColor: cardSurface,
                  borderColor: COLORS.brandBlue,
                },
              ]}
              onPress={() => setShowIssueOptions(true)}
            >
              <Text
                style={[
                  styles.issueSelectorText,
                  {
                    color: selectedIssue
                      ? textPrimary
                      : textSecondary,
                  },
                ]}
              >
                {selectedIssue || 'Choose an issue to report'}
              </Text>

              <Text style={styles.selectorArrow}>▼</Text>
            </TouchableOpacity>

            {selectedIssue === 'Other' && (
              <View>
                <Text style={[styles.fieldLabel, { color: textPrimary }]}>
                  Additional comments
                </Text>

                <TextInput
                  value={comment}
                  onChangeText={setComment}
                  placeholder="Please describe the issue..."
                  placeholderTextColor={darkMode ? '#929AA5' : '#89939E'}
                  multiline
                  textAlignVertical="top"
                  style={[
                    styles.commentInput,
                    {
                      backgroundColor: cardSurface,
                      color: textPrimary,
                      borderColor: COLORS.brandBlue,
                    },
                  ]}
                />
              </View>
            )}

            <TouchableOpacity
              activeOpacity={0.85}
              disabled={submitting}
              onPress={handleSubmitReport}
              style={[
                styles.reportButton,
                submitting && styles.disabledButton,
              ]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.reportButtonText}>Report</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* UPCOMING COLLECTION OPTIONS */}
      <Modal
        visible={showUpcomingOptions}
        transparent
        animationType="fade"
        onRequestClose={() => setShowUpcomingOptions(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: cardSurface },
            ]}
          >
            <Text style={[styles.modalTitle, { color: textPrimary }]}>
              Upcoming Collections
            </Text>

            <ScrollView
              style={styles.optionsScroll}
              keyboardShouldPersistTaps="handled"
            >
              {upcomingSchedules.map((item) => {
                const selected =
                  selectedUpcoming === item.schedule_id;

                return (
                  <TouchableOpacity
                    key={item.schedule_id}
                    activeOpacity={0.8}
                    onPress={() => {
                      setSelectedUpcoming(item.schedule_id);
                      setShowUpcomingOptions(false);
                    }}
                    style={[
                      styles.upcomingOption,
                      selected && styles.selectedOption,
                    ]}
                  >
                    <View style={styles.optionTextContainer}>
                      <Text
                        style={[
                          styles.optionDate,
                          { color: textPrimary },
                        ]}
                      >
                        {formatDate(item.collection_date)}
                      </Text>

                      <Text
                        style={[
                          styles.optionSubtitle,
                          { color: textSecondary },
                        ]}
                      >
                        {item.waste_type?.toUpperCase() || 'COLLECTION'}
                        {' • '}
                        {formatTime(item.start_time)}
                      </Text>
                    </View>

                    {selected && (
                      <Text style={styles.selectedCheck}>✓</Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => setShowUpcomingOptions(false)}
            >
              <Text style={styles.closeButtonText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ISSUE OPTIONS MODAL */}
      <Modal
        visible={showIssueOptions}
        transparent
        animationType="fade"
        onRequestClose={() => setShowIssueOptions(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: cardSurface },
            ]}
          >
            <Text style={[styles.modalTitle, { color: textPrimary }]}>
              Select an issue
            </Text>

            <ScrollView style={styles.optionsScroll}>
              {ISSUE_OPTIONS.map((option) => {
                const selected = selectedIssue === option;

                return (
                  <TouchableOpacity
                    key={option}
                    activeOpacity={0.8}
                    onPress={() => handleSelectIssue(option)}
                    style={[
                      styles.optionRow,
                      selected && styles.selectedOption,
                    ]}
                  >
                    <View
                      style={[
                        styles.radioOuter,
                        selected && styles.radioOuterSelected,
                      ]}
                    >
                      {selected && <View style={styles.radioInner} />}
                    </View>

                    <Text
                      style={[
                        styles.optionText,
                        { color: textPrimary },
                      ]}
                    >
                      {option}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => setShowIssueOptions(false)}
            >
              <Text style={styles.closeButtonText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },

  content: {
    paddingHorizontal: 18,
    paddingTop: 28,
    paddingBottom: 36,
  },

  pageTitle: {
    fontSize: 32,
    fontWeight: '800',
    marginBottom: 22,
    paddingHorizontal: 6,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },

  sectionLabel: {
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginBottom: 8,
  },

  todayBadge: {
    backgroundColor: COLORS.brandBlue,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 20,
    marginBottom: 8,
  },

  todayBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },

  currentDate: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 12,
    marginLeft: 2,
  },

  scheduleCard: {
    borderWidth: 2,
    borderColor: COLORS.brandBlue,
    borderRadius: 10,
    padding: 14,
  },

  upcomingSection: {
    marginTop: 22,
  },

  scheduleTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  numberCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.brandBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },

  numberText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
  },

  scheduleMain: {
    flex: 1,
    marginLeft: 12,
  },

  wasteType: {
    fontSize: 16,
    fontWeight: '900',
  },

  scheduleTime: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 5,
  },

  truckBadge: {
    backgroundColor: COLORS.brandBlue,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 7,
    marginLeft: 8,
  },

  truckBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },

  scheduleDivider: {
    height: 1,
    backgroundColor: '#AAB5C0',
    marginVertical: 11,
  },

  scheduleBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  dayText: {
    color: COLORS.brandBlue,
    fontSize: 12,
    fontWeight: '800',
    flex: 1,
  },

  viewRouteText: {
    color: COLORS.brandBlue,
    fontSize: 13,
    fontWeight: '900',
    textDecorationLine: 'underline',
    marginLeft: 8,
  },

  // Dropdown is integrated into the upcoming collection card.
  dropdownButton: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },

  dropdownDate: {
    flex: 1,
    fontSize: 13,
    fontWeight: '900',
  },

  dropdownArrow: {
    color: COLORS.brandBlue,
    fontSize: 15,
    marginLeft: 10,
  },

  messageCard: {
    borderRadius: 10,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#AAB5C0',
  },

  messageText: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 9,
    lineHeight: 20,
  },

  noScheduleIcon: {
    fontSize: 30,
    marginBottom: 10,
  },

  noScheduleTitle: {
    fontSize: 17,
    fontWeight: '900',
    textAlign: 'center',
  },

  errorTitle: {
    color: '#D9534F',
    fontSize: 17,
    fontWeight: '900',
  },

  retryButton: {
    backgroundColor: COLORS.brandBlue,
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 7,
    marginTop: 15,
  },

  retryButtonText: {
    color: '#FFFFFF',
    fontWeight: '900',
  },

  reportSection: {
    marginTop: 30,
  },

  reportTitle: {
    fontSize: 23,
    fontWeight: '900',
    marginBottom: 7,
  },

  reportDescription: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 20,
  },

  fieldLabel: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 9,
  },

  issueSelector: {
    minHeight: 54,
    borderWidth: 1.5,
    borderRadius: 8,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 19,
  },

  issueSelectorText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
  },

  selectorArrow: {
    color: COLORS.brandBlue,
    fontSize: 13,
    marginLeft: 10,
  },

  commentInput: {
    minHeight: 115,
    borderWidth: 1.5,
    borderRadius: 8,
    padding: 13,
    fontSize: 14,
    marginBottom: 19,
  },

  reportButton: {
    minHeight: 50,
    borderRadius: 8,
    backgroundColor: COLORS.brandBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },

  reportButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },

  disabledButton: {
    opacity: 0.6,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },

  modalCard: {
    borderRadius: 12,
    padding: 18,
    maxHeight: '85%',
  },

  modalTitle: {
    fontSize: 19,
    fontWeight: '900',
    marginBottom: 15,
  },

  optionsScroll: {
    maxHeight: 420,
  },

  upcomingOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#AAB5C0',
    borderRadius: 7,
  },

  optionTextContainer: {
    flex: 1,
  },

  optionDate: {
    fontSize: 13,
    fontWeight: '900',
  },

  optionSubtitle: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 5,
  },

  selectedCheck: {
    color: COLORS.brandBlue,
    fontSize: 20,
    fontWeight: '900',
    marginLeft: 10,
  },

  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: '#AAB5C0',
  },

  selectedOption: {
    backgroundColor: 'rgba(35, 115, 220, 0.10)',
  },

  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#829087',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  radioOuterSelected: {
    borderColor: COLORS.brandBlue,
  },

  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.brandBlue,
  },

  optionText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
  },

  closeButton: {
    backgroundColor: COLORS.brandBlue,
    padding: 12,
    borderRadius: 7,
    alignItems: 'center',
    marginTop: 18,
  },

  closeButtonText: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
});
