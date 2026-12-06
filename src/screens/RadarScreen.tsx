import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  Animated,
  Alert,
  Dimensions,
  Modal,
} from 'react-native';

import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../context/AuthContextV2';

import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';

import {
  Map as MapLibreMap,
  Camera,
} from '@maplibre/maplibre-react-native';

import {
  NearbyUser,
} from '../services/nearbyDetection';

import {
  calculateMatchScore,
  getMarkerColor,
  shouldTriggerMutualRadar,
  type UserProfile,
  type MatchScore,
} from '../services/matchingAlgorithm';

import {
  filterByRadarMode,
  getRelevantZones,
  type RadarMode,
  type InterestZone,
} from '../services/radarModes';

import { apiRequest } from '../services/apiClient';
import { getDeviceLocation } from '../services/deviceLocation';

const { width, height } = Dimensions.get('window');

const RadarScreen = () => {
  const navigation = useNavigation<any>();
  const { user: authUser, token, updateLocation, logout } = useAuth();

  const mapRef = useRef(null);

  const [radarMode, setRadarMode] = useState<RadarMode>('love');
  const [showPremium, setShowPremium] = useState(false);
  const [currentUserIndex, setCurrentUserIndex] = useState(0);
  const [matchScores, setMatchScores] = useState<
    Record<string, MatchScore>
  >({});
  const [selectedUser, setSelectedUser] = useState<string | null>(null);
  const [userZones, setUserZones] = useState<InterestZone[]>([]);
  const [highMatchCount, setHighMatchCount] = useState(0);

  const [nearbyUsers, setNearbyUsers] = useState<NearbyUser[]>([]);

  const [detectionCleanup, setDetectionCleanup] = useState<
    (() => void) | null
  >(null);

  const [sweepLineHeight, setSweepLineHeight] = useState(100);
  const [matchedUsers, setMatchedUsers] = useState<string[]>([]);
  const [notifiedMatches, setNotifiedMatches] = useState<string[]>([]);

  const [markerLocation, setMarkerLocation] = useState({
    latitude: authUser?.location?.latitude ?? 41.9981,
    longitude: authUser?.location?.longitude ?? 21.4254,
    title: authUser?.city || 'Skopje',
  });

  const [radarLoading, setRadarLoading] = useState(false);
  const [radarError, setRadarError] = useState('');

  /*
   * Current user profile.
   *
   * This is still mock data for now.
   * Authentication itself is handled by AuthContextV2.
   */
  const currentUserProfile: UserProfile = {
    id: authUser?.id ?? 'current-user',
    name: authUser?.name ?? 'You',
    age: authUser?.age ?? 28,
    interests: authUser?.interests ?? ['fitness', 'travel', 'gaming', 'cooking'],
    goals: authUser?.goals ?? ['relationship', 'networking'],
    lastActive: new Date(),
    latitude: markerLocation.latitude,
    longitude: markerLocation.longitude,
  };

  /*
   * Calculate matches on mount and whenever
   * the radar mode or nearby users change.
   */
  useEffect(() => {
    const filteredUsers = filterByRadarMode(
      nearbyUsers,
      radarMode,
    );

    const userProfiles: UserProfile[] = filteredUsers.map(
      (user, idx) => ({
        id: user.id,
        name: user.name,
        age: user.age,

        interests:
          [
            ['fitness', 'travel', 'gaming'],
            ['cooking', 'travel', 'art'],
            ['fitness', 'sports', 'music'],
          ][idx] || ['travel'],

        goals:
          [
            ['relationship', 'networking'],
            ['friendship', 'dating'],
            ['networking', 'events'],
          ][idx] || ['dating'],

        lastActive: new Date(
          Date.now() -
            Math.random() * 24 * 60 * 60 * 1000,
        ),

        latitude:
          41.9981 +
          (Math.random() - 0.5) * 0.01,

        longitude:
          21.4254 +
          (Math.random() - 0.5) * 0.01,
      }),
    );

    const scoresObj: Record<string, MatchScore> = {};
    let highMatches = 0;

    userProfiles.forEach(userProfile => {
      const score = calculateMatchScore(
        currentUserProfile,
        userProfile,
      );

      scoresObj[userProfile.id] = score;

      if (score.matchPercentage >= 80) {
        highMatches++;
      }
    });

    setMatchScores(scoresObj);
    setHighMatchCount(highMatches);

    Object.values(scoresObj).forEach(score => {
      if (
        shouldTriggerMutualRadar(
          score.matchPercentage,
          score.distance,
        )
      ) {
        console.log(
          `Mutual Radar triggered for user ${score.userId}`,
        );
      }
    });
  }, [radarMode, nearbyUsers]);

  /*
   * Get relevant interest zones.
   */
  useEffect(() => {
    const zones = getRelevantZones(
      currentUserProfile.interests,
    );

    setUserZones(zones);
  }, []);

  /*
   * Gamification:
   * scan every 30 seconds.
   */
  useEffect(() => {
    const scanInterval = setInterval(() => {
      if (highMatchCount >= 3) {
        Alert.alert(
          '🎉 High Compatibility Alert',
          `${highMatchCount} new people with over 80% compatibility in your area!`,
        );
      }
    }, 30000);

    return () => clearInterval(scanInterval);
  }, [highMatchCount]);

  /*
   * Fetch location from Nominatim.
   */
  const fetchLocationFromNominatim = async (
    query: string,
  ) => {
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
          query,
        )}&format=json&limit=1`,
        {
          headers: {
            'User-Agent': 'AmorviApp/1.0',
          },
        },
      );

      if (!response.ok) {
        console.warn(
          `Nominatim API returned status ${response.status}`,
        );
        return;
      }

      const text = await response.text();
      const data = JSON.parse(text);

      if (
        data &&
        Array.isArray(data) &&
        data.length > 0
      ) {
        const {
          lat,
          lon,
          display_name,
        } = data[0];

        setMarkerLocation({
          latitude: parseFloat(lat),
          longitude: parseFloat(lon),
          title: display_name || query,
        });
      }
    } catch (error) {
      console.warn(
        'Could not fetch location from Nominatim, using defaults:',
        error,
      );
    }
  };

  /*
   * Animation values.
   */
  const ring1Anim = useRef(
    new Animated.Value(1),
  ).current;

  const ring2Anim = useRef(
    new Animated.Value(1),
  ).current;

  const ring3Anim = useRef(
    new Animated.Value(1),
  ).current;

  const rotateAnim = useRef(
    new Animated.Value(0),
  ).current;

  const ring1Opacity = useRef(
    new Animated.Value(0.8),
  ).current;

  const ring2Opacity = useRef(
    new Animated.Value(0.8),
  ).current;

  const ring3Opacity = useRef(
    new Animated.Value(0.8),
  ).current;

  const sweepGlowAnim = useRef(
    new Animated.Value(0),
  ).current;

  /*
   * Fetch Skopje location on mount.
   */
  useEffect(() => {
    fetchLocationFromNominatim('Skopje');
  }, []);

  /*
   * Radar animations.
   */
  useEffect(() => {
    const createRipple = (
      scaleAnim: Animated.Value,
      opacityAnim: Animated.Value,
      delay: number,
    ) => {
      return Animated.loop(
        Animated.sequence([
          Animated.delay(delay),

          Animated.parallel([
            Animated.timing(scaleAnim, {
              toValue: 1.4,
              duration: 2500,
              useNativeDriver: true,
            }),

            Animated.timing(opacityAnim, {
              toValue: 0,
              duration: 2500,
              useNativeDriver: true,
            }),
          ]),

          Animated.parallel([
            Animated.timing(scaleAnim, {
              toValue: 1,
              duration: 0,
              useNativeDriver: true,
            }),

            Animated.timing(opacityAnim, {
              toValue: 0.8,
              duration: 0,
              useNativeDriver: true,
            }),
          ]),
        ]),
      );
    };

    const rotationAnimation = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(rotateAnim, {
            toValue: 1,
            duration: 5000,
            useNativeDriver: true,
          }),

          Animated.sequence([
            Animated.timing(sweepGlowAnim, {
              toValue: 1,
              duration: 500,
              useNativeDriver: true,
            }),

            Animated.timing(sweepGlowAnim, {
              toValue: 0.3,
              duration: 4500,
              useNativeDriver: true,
            }),
          ]),
        ]),
      ]),
    );

    const animations = Animated.parallel([
      createRipple(
        ring1Anim,
        ring1Opacity,
        0,
      ),

      createRipple(
        ring2Anim,
        ring2Opacity,
        400,
      ),

      createRipple(
        ring3Anim,
        ring3Opacity,
        800,
      ),

      rotationAnimation,
    ]);

    animations.start();

    return () => {
      animations.stop();
    };
  }, []);

  /*
   * Cleanup detection.
   */
  useEffect(() => {
    return () => {
      if (detectionCleanup) {
        detectionCleanup();
      }
    };
  }, [detectionCleanup]);

  /*
   * Update sweep line height.
   */
  useEffect(() => {
    if (nearbyUsers.length === 0) {
      setSweepLineHeight(100);
      return;
    }

    const maxDistance = Math.max(
      ...nearbyUsers.map(user => user.distance),
    );

    const lineHeight =
      50 +
      (maxDistance / 30) * 50 +
      30;

    setSweepLineHeight(lineHeight);
  }, [nearbyUsers]);

  const currentUser =
    nearbyUsers[currentUserIndex];

  const handleLike = () => {
    if (!currentUser) {
      return;
    }

    setMatchedUsers(prev =>
      prev.includes(currentUser.id)
        ? prev
        : [...prev, currentUser.id],
    );

    setCurrentUserIndex(
      prev =>
        (prev + 1) %
        nearbyUsers.length,
    );
  };

  const handleSendMatchNotification = (
    userId: string,
  ) => {
    const user = nearbyUsers.find(
      candidate => candidate.id === userId,
    );

    const matchScore =
      matchScores[userId];

    if (!user || !matchScore) {
      return;
    }

    if (notifiedMatches.includes(userId)) {
      Alert.alert(
        'Already sent',
        `${user.name} already received your match notification.`,
      );

      return;
    }

    setMatchedUsers(prev =>
      prev.includes(userId)
        ? prev
        : [...prev, userId],
    );

    setNotifiedMatches(prev => [
      ...prev,
      userId,
    ]);

    Alert.alert(
      'Match notification sent',
      `${user.name} will see: "Someone nearby felt a spark with you. You have a ${matchScore.matchPercentage}% match on Amorvi."`,
    );
  };

  const handlePass = () => {
    if (nearbyUsers.length === 0) {
      return;
    }

    setCurrentUserIndex(
      prev =>
        (prev + 1) %
        nearbyUsers.length,
    );
  };

  const handleTravelersSelect = () => {
    const travelerUsers =
      nearbyUsers.filter(user =>
        user.interests?.some(
          interest =>
            interest
              .toLowerCase()
              .includes('travel'),
        ),
      );

    if (travelerUsers.length === 0) {
      Alert.alert(
        'No Travelers Found',
        'There are no nearby users matching travel interests right now. Try again later.',
      );

      return;
    }

    navigation.navigate('Swipe', {
      travelerResults: travelerUsers,
    });
  };

  /*
   * Calculate marker position.
   */
  const getMarkerPosition = (
    distance: number,
    idx: number,
  ) => {
    const maxRadius = Math.min(width * 0.34, 138);
    const angle = idx * 120;

    const radius = Math.min(
      (distance / 20) * maxRadius,
      maxRadius,
    );

    const radians =
      (angle * Math.PI) / 180;

    const x =
      radius * Math.cos(radians);

    const y =
      radius * Math.sin(radians);

    return { x, y };
  };

  /*
   * Format distance.
   */
  const formatDistance = (
    distance: number,
  ) => {
    if (distance < 1) {
      return `${Math.round(
        distance * 1000,
      )}m`;
    }

    return `${distance.toFixed(1)}km`;
  };

  /*
   * Load nearby users.
   */
  const loadNearbyUsers = useCallback(async () => {
    if (!token) return;
    setRadarLoading(true);
    setRadarError('');
    try {
      let latitude = authUser?.location?.latitude;
      let longitude = authUser?.location?.longitude;
      try {
        const point = await getDeviceLocation();
        latitude = point.latitude;
        longitude = point.longitude;
        await updateLocation(point.latitude, point.longitude);
        setMarkerLocation({ latitude: point.latitude, longitude: point.longitude, title: authUser?.city || 'My location' });
      } catch (locationError) {
        console.warn('Could not refresh device location:', locationError);
      }
      if (latitude == null || longitude == null) {
        setRadarError('Set your location to find nearby users.');
        setNearbyUsers([]);
        return;
      }
      const result = await apiRequest<{users?:any[]}>(token, '/users/nearby');
      setNearbyUsers((result.users ?? []).map((item:any) => ({
        id:item.id,
        name:item.name,
        age:item.age,
        distance:item.distance ?? 0,
        latitude:item.location?.latitude,
        longitude:item.location?.longitude,
        interests:item.interests ?? [],
        countries:[],
        bio:item.bio ?? '',
        city:item.city ?? '',
        goals:item.goals ?? [],
      })));
    } catch (error:any) {
      setRadarError(error?.message || 'Could not load nearby users.');
      setNearbyUsers([]);
    } finally {
      setRadarLoading(false);
    }
  }, [token, updateLocation]);

  useEffect(() => { loadNearbyUsers(); }, [loadNearbyUsers]);

  return (
    <View style={styles.container}>
      <MapLibreMap
        ref={mapRef}
        style={styles.fullMap}
        mapStyle={{
          version: 8,

          sources: {
            'osm-tiles': {
              type: 'raster',
              tiles: [
                'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
              ],
              tileSize: 256,
            },
          },

          layers: [
            {
              id: 'osm-tiles',
              type: 'raster',
              source: 'osm-tiles',
            },
          ],
        }}
      >
        <Camera
          zoom={13}
          center={[
            markerLocation.longitude,
            markerLocation.latitude,
          ]}
          duration={200}
        />
      </MapLibreMap>

      {/* Radar Overlay */}
      <LinearGradient
        pointerEvents="box-none"
        colors={[
          'rgba(255, 82, 164, 0.27)',
          'rgba(95, 74, 154, 0.18)',
          'rgba(255, 107, 157, 0.22)',
        ]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.radarOverlay}
      >
        <View style={styles.radarContainer}>
          {/* Animated rings */}
          <Animated.View
            style={[
              styles.ring,
              styles.ring1,
              {
                transform: [
                  { scale: ring1Anim },
                ],
                opacity: ring1Opacity,
              },
            ]}
          />

          <Animated.View
            style={[
              styles.ring,
              styles.ring2,
              {
                transform: [
                  { scale: ring2Anim },
                ],
                opacity: ring2Opacity,
              },
            ]}
          />

          <Animated.View
            style={[
              styles.ring,
              styles.ring3,
              {
                transform: [
                  { scale: ring3Anim },
                ],
                opacity: ring3Opacity,
              },
            ]}
          />

          {/* Static rings */}
          <View
            style={[
              styles.ring,
              styles.ring4,
            ]}
          />

          <View
            style={[
              styles.ring,
              styles.ring5,
            ]}
          />

          {/* Grid */}
          <View
            style={
              styles.gridLineVertical
            }
          />

          <View
            style={[
              styles.gridLineVertical,
              { left: '50%' },
            ]}
          />

          <View
            style={
              styles.gridLineHorizontal
            }
          />

          <View
            style={[
              styles.gridLineHorizontal,
              { top: '50%' },
            ]}
          />

          {/* Radar sweep */}
          <Animated.View
            style={[
              styles.radarSweep,
              {
                height:
                  sweepLineHeight,

                transform: [
                  {
                    rotate:
                      rotateAnim.interpolate(
                        {
                          inputRange: [
                            0,
                            1,
                          ],
                          outputRange: [
                            '0deg',
                            '360deg',
                          ],
                        },
                      ),
                  },
                ],

                opacity:
                  sweepGlowAnim,
              },
            ]}
          />

          {/* Center heart */}
          <View
            style={
              styles.centerHeart
            }
          >
            <View
              style={
                styles.heartCheckmark
              }
            >
              <Icon
                name="heart"
                size={40}
                color="#FFF"
              />

            </View>
          </View>

          {/* User markers */}
          {nearbyUsers.map(
            (user, idx) => {
              const matchScore =
                matchScores[user.id];

              if (!matchScore) {
                return null;
              }

              const pos =
                getMarkerPosition(
                  user.distance,
                  idx,
                );

              const color =
                getMarkerColor(
                  matchScore.matchPercentage,
                );

              const markerSize = 48;

              return (
                <TouchableOpacity
                  key={user.id}
                  style={[
                    styles.userMarker,
                    {
                      left:
                        Math.min(width * 0.84, 360) / 2 +
                        pos.x -
                        markerSize / 2,

                      top:
                        Math.min(width * 0.84, 360) / 2 +
                        pos.y -
                        markerSize / 2,
                    },
                  ]}
                  onPress={() =>
                    setSelectedUser(
                      user.id,
                    )
                  }
                >
                  <View
                    style={[
                      styles.userMarkerGradient,
                      {
                        backgroundColor:
                          color,

                        width:
                          markerSize,

                        height:
                          markerSize,

                        borderRadius:
                          markerSize / 2,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.markerText,
                        {
                          fontSize: 14,
                          fontWeight:
                            '700',
                        },
                      ]}
                    >
                      {
                        matchScore.matchPercentage
                      }
                      %
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            },
          )}

          {/* Interest zones */}
          {userZones.map(
            (zone, idx) => {
              const colors = [
                '#4CAF50',
                '#2196F3',
                '#FF9800',
                '#9C27B0',
              ];

              const color =
                colors[idx] ||
                '#4CAF50';

              return (
                <View
                  key={zone.id}
                  style={[
                    styles.interestZone,
                    {
                      left:
                        Math.min(width * 0.84, 360) / 2 +
                        (zone.longitude -
                          21.4254) *
                          5000,

                      top:
                        Math.min(width * 0.84, 360) / 2 -
                        (zone.latitude -
                          41.9981) *
                          5000,

                      borderColor:
                        color,

                      backgroundColor:
                        `${color}20`,
                    },
                  ]}
                >
                  <Text
                    style={
                      styles.zoneName
                    }
                  >
                    {zone.name.split(
                      ' ',
                    )[0]}
                  </Text>
                </View>
              );
            },
          )}
        </View>
      </LinearGradient>

      {/* UI overlay */}
      <View
        pointerEvents="box-none"
        style={
          styles.overlayContainer
        }
      >
        <StatusBar
          barStyle="light-content"
        />

        {/* Header */}
        <View style={styles.headerOverlay}>
          <View style={styles.headerContent}>
            <View style={styles.headerHeartCircle}>
              <Icon name="heart" size={29} color="#FFF" />
            </View>
            <View>
              <Text style={styles.headerTitle}>Amorvi</Text>
              <Text style={styles.headerSubtitle}>Сподели патувања • Запознај луѓе ✨</Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.headerLogout}
            onPress={() => setShowPremium(true)}
            accessibilityRole="button"
            accessibilityLabel="Open Amorvi Premium"
          >
            <Icon name="wallet-outline" size={24} color="#FFF" />
          </TouchableOpacity>
        </View>

        <View pointerEvents="box-none" style={styles.mapTopControls}>
          <View style={styles.waterChip}>
            <Icon name="map-outline" size={19} color="#FFF" />
            <Text style={styles.waterChipText}>Водно</Text>
          </View>
          <TouchableOpacity style={styles.locationTarget} onPress={() => fetchLocationFromNominatim('Skopje')}>
            <Icon name="locate" size={25} color="#FFF" />
          </TouchableOpacity>
        </View>

        {/* Bottom controls */}
        <View
          style={
            styles.bottomControls
          }
        >
          <View
            style={
              styles.radarModeBar
            }
          >
            <TouchableOpacity
              style={[
                styles.modeButton,
                radarMode ===
                  'love' &&
                  styles.modeButtonActive,
                styles.modeDivider,
              ]}
              onPress={() =>
                setRadarMode('love')
              }
            >
              <Icon
                name="heart"
                size={27}
                color="#FFF"
              />

              <Text
                style={
                  styles.modeText
                }
              >
                Love
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.modeButton,
                radarMode ===
                  'friend' &&
                  styles.modeButtonActive,
                styles.modeDivider,
              ]}
              onPress={() =>
                setRadarMode(
                  'friend',
                )
              }
            >
              <Icon
                name="people"
                size={27}
                color="#FFF"
              />

              <Text
                style={
                  styles.modeText
                }
              >
                Friends
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.modeButton,
                radarMode ===
                  'business' &&
                  styles.modeButtonActive,
                styles.modeDivider,
              ]}
              onPress={() =>
                setRadarMode(
                  'business',
                )
              }
            >
              <Icon
                name="briefcase"
                size={27}
                color="#FFF"
              />

              <Text
                style={
                  styles.modeText
                }
              >
                Business
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.modeButton,
                radarMode ===
                  'event' &&
                  styles.modeButtonActive,
              ]}
              onPress={() =>
                setRadarMode('event')
              }
            >
              <Icon
                name="star"
                size={27}
                color="#FFF"
              />

              <Text
                style={
                  styles.modeText
                }
              >
                Events
              </Text>
            </TouchableOpacity>
          </View>
          {radarMode === 'love' && (
            <View pointerEvents="none" style={styles.activeModeDot} />
          )}

          <TouchableOpacity
            style={
              styles.travelersButton
            }
            onPress={
              handleTravelersSelect
            }
          >
            <LinearGradient
              colors={['#FF4F96', '#D52FCB', '#7850FF']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.travelersGradient}
            />
            <Icon
              name="airplane"
              size={27}
              color="#FFF"
            />

            <Text
              style={
                styles.travelersText
              }
            >
              Travelers
            </Text>
            <Icon name="chevron-forward" size={24} color="#FFF" />
          </TouchableOpacity>
        </View>

        {/* Match information */}
        {selectedUser &&
          matchScores[
            selectedUser
          ] && (
            <View
              style={
                styles.matchInfoCard
              }
            >
              <TouchableOpacity
                style={
                  styles.closeButton
                }
                onPress={() =>
                  setSelectedUser(
                    null,
                  )
                }
              >
                <Icon
                  name="close"
                  size={24}
                  color="#FFF"
                />
              </TouchableOpacity>

              {nearbyUsers.find(
                user =>
                  user.id ===
                  selectedUser,
              ) && (
                <>
                  <View
                    style={
                      styles.cardHeader
                    }
                  >
                    <View>
                      <Text
                        style={
                          styles.matchName
                        }
                      >
                        {
                          nearbyUsers.find(
                            u =>
                              u.id ===
                              selectedUser,
                          )!.name
                        }
                      </Text>

                      <Text
                        style={
                          styles.matchAge
                        }
                      >
                        {
                          nearbyUsers.find(
                            u =>
                              u.id ===
                              selectedUser,
                          )!.age
                        }{' '}
                        years old
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.matchBadge,
                        {
                          backgroundColor:
                            getMarkerColor(
                              matchScores[
                                selectedUser
                              ]!
                                .matchPercentage,
                            ),
                        },
                      ]}
                    >
                      <Text
                        style={
                          styles.matchBadgeText
                        }
                      >
                        {
                          matchScores[
                            selectedUser
                          ]!
                            .matchPercentage
                        }
                        %
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={[
                      styles.sendMatchButton,

                      notifiedMatches.includes(
                        selectedUser,
                      ) &&
                        styles.sendMatchButtonSent,
                    ]}
                    onPress={() =>
                      handleSendMatchNotification(
                        selectedUser,
                      )
                    }
                    activeOpacity={0.85}
                  >
                    <Icon
                      name={
                        notifiedMatches.includes(
                          selectedUser,
                        )
                          ? 'heart'
                          : 'heart-outline'
                      }
                      size={22}
                      color="#FFF"
                    />

                    <Text
                      style={
                        styles.sendMatchText
                      }
                    >
                      {notifiedMatches.includes(
                        selectedUser,
                      )
                        ? 'Match sent'
                        : 'Send match'}
                    </Text>
                  </TouchableOpacity>

                  <View
                    style={
                      styles.distanceSection
                    }
                  >
                    <Icon
                      name="location"
                      size={16}
                      color="#FF6B9D"
                    />

                    <Text
                      style={
                        styles.distanceText
                      }
                    >
                      {formatDistance(
                        nearbyUsers.find(
                          u =>
                            u.id ===
                            selectedUser,
                        )!.distance,
                      )}{' '}
                      away
                    </Text>
                  </View>

                  <View
                    style={
                      styles.matchPercentageBar
                    }
                  >
                    <View
                      style={[
                        styles.matchPercentageFill,
                        {
                          width: `${matchScores[selectedUser]!.matchPercentage}%`,
                          backgroundColor:
                            getMarkerColor(
                              matchScores[
                                selectedUser
                              ]!
                                .matchPercentage,
                            ),
                        },
                      ]}
                    />
                  </View>

                  <Text
                    style={
                      styles.matchPercentageText
                    }
                  >
                    {
                      matchScores[
                        selectedUser
                      ]!
                        .matchPercentage
                    }
                    % Match
                  </Text>

                  {matchScores[
                    selectedUser
                  ]!.reasons.length >
                    0 && (
                    <View
                      style={
                        styles.reasonsList
                      }
                    >
                      <Text
                        style={
                          styles.reasonsTitle
                        }
                      >
                        Why you match:
                      </Text>

                      {matchScores[
                        selectedUser
                      ]!.reasons
                        .slice(0, 4)
                        .map(
                          (
                            reason: string,
                            idx: number,
                          ) => (
                            <Text
                              key={idx}
                              style={
                                styles.reasonText
                              }
                            >
                              ✓ {reason}
                            </Text>
                          ),
                        )}
                    </View>
                  )}
                </>
              )}
            </View>
          )}
      </View>
      <Modal
        visible={showPremium}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPremium(false)}
      >
        <View style={styles.premiumBackdrop}>
          <View style={styles.premiumCard}>
            <View style={styles.premiumIcon}>
              <Icon name="wallet" size={30} color="#FFF" />
            </View>
            <Text style={styles.premiumTitle}>Amorvi Premium</Text>
            <Text style={styles.premiumDescription}>
              Premium membership details will be available here soon.
            </Text>
            <TouchableOpacity
              style={styles.premiumCloseButton}
              onPress={() => setShowPremium(false)}
            >
              <Text style={styles.premiumCloseText}>Got it</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#6C5B7B',
  },

  fullMap: {
    ...StyleSheet.absoluteFillObject,
  },

  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  headerTitle: {
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '900',
    color: '#FFF',
  },

  headerSubtitle: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.92)',
    fontWeight: '600',
  },

  headerHeartCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255,107,157,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  radarContainer: {
    width: Math.min(width * 0.84, 360),
    height: Math.min(width * 0.84, 360),
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 20,
    position: 'relative',
  },

  ring: {
    position: 'absolute',
    borderRadius: 1000,
    borderWidth: 2,
    borderColor:
      'rgba(255, 255, 255, 0.6)',
  },

  ring1: {
    width: '36%',
    height: '36%',
  },

  ring2: {
    width: '62%',
    height: '62%',
  },

  ring3: {
    width: '88%',
    height: '88%',
  },

  ring4: {
    width: '112%',
    height: '112%',
  },

  ring5: {
    width: '136%',
    height: '136%',
  },

  radarSweep: {
    position: 'absolute',
    width: 2,
    backgroundColor:
      'rgba(255, 107, 157, 0.8)',
    shadowColor: '#FF6B9D',
    shadowOffset: {
      width: 0,
      height: 0,
    },
    shadowOpacity: 1,
    shadowRadius: 15,
    elevation: 8,
  },

  gridLineVertical: {
    position: 'absolute',
    width: 1,
    height: 200,
    backgroundColor:
      'rgba(255, 255, 255, 0.2)',
  },

  gridLineHorizontal: {
    position: 'absolute',
    width: 200,
    height: 1,
    backgroundColor:
      'rgba(255, 255, 255, 0.2)',
  },

  userMarker: {
    position: 'absolute',
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },

  markerText: {
    color: '#FFF',
    fontWeight: 'bold',
    fontSize: 12,
  },

  userMarkerGradient: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFF',
    shadowColor: '#999',
    shadowOffset: {
      width: 0,
      height: 0,
    },
    shadowOpacity: 0.6,
    shadowRadius: 10,
    elevation: 6,
  },

  centerHeart: {
    width: 132,
    height: 132,
    borderRadius: 66,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#FF6B9D',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    backgroundColor: 'rgba(255, 51, 139, 0.52)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.48)',
    shadowOpacity: 0.55,
    shadowRadius: 15,
    elevation: 8,
  },

  heartCheckmark: {
    justifyContent: 'center',
    alignItems: 'center',
  },

  overlayContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'space-between',
    pointerEvents: 'box-none',
  },

  radarOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    pointerEvents: 'box-none',
  },

  headerOverlay: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginHorizontal: 18,
    marginTop: 18,
    paddingHorizontal: 18,
    paddingVertical: 11,
    minHeight: 88,
    borderRadius: 48,
    borderWidth: 1.4,
    borderColor: 'rgba(255,255,255,0.48)',
    backgroundColor: 'rgba(62,42,93,0.70)',
    shadowColor: '#ff77c8',
    shadowOpacity: 0.3,
    shadowRadius: 18,
    elevation: 10,
  },

  headerLogout: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(255,255,255,0.17)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  premiumBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: 'rgba(18,12,34,0.68)',
  },

  premiumCard: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    padding: 28,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: '#39284F',
  },

  premiumIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,79,150,0.65)',
    marginBottom: 16,
  },

  premiumTitle: {
    color: '#FFF',
    fontSize: 24,
    fontWeight: '800',
    marginBottom: 8,
  },

  premiumDescription: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 22,
  },

  premiumCloseButton: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: 13,
    borderRadius: 24,
    backgroundColor: '#F52E8A',
  },

  premiumCloseText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
  },

  mapTopControls: {
    position: 'absolute',
    top: 112,
    left: 24,
    right: 24,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  waterChip: {
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderRadius: 23,
    backgroundColor: 'rgba(76,75,118,0.84)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    gap: 8,
  },

  waterChipText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
  },

  locationTarget: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(76,75,118,0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  bottomControls: {
    position: 'relative',
    marginHorizontal: 18,
    marginBottom: 48,
    padding: 9,
    borderRadius: 42,
    borderWidth: 1.2,
    borderColor: 'rgba(255,255,255,0.34)',
    backgroundColor: 'rgba(43,35,73,0.83)',
    shadowColor: '#ff68bb',
    shadowOpacity: 0.36,
    shadowRadius: 20,
    elevation: 12,
  },

  radarModeBar: {
    position: 'relative',
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    gap: 6,
  },

  travelersButton: {
    position: 'relative',
    marginTop: 12,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 34,
    backgroundColor: '#D22FCE',
    borderWidth: 1.2,
    borderColor: 'rgba(255,255,255,0.55)',
    gap: 10,
    overflow: 'hidden',
  },

  travelersGradient: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 34,
  },

  travelersText: {
    color: '#FFF',
    fontSize: 20,
    fontWeight: '800',
  },

  modeButton: {
    flex: 1,
    height: 58,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    borderRadius: 30,
    gap: 5,
  },

  modeDivider: {
    borderRightWidth: 1,
    borderRightColor: 'rgba(255,255,255,0.24)',
  },

  activeModeDot: {
    position: 'absolute',
    top: 69,
    left: '13%',
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#FF5BA6',
    shadowColor: '#FF5BA6',
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 5,
  },

  modeButtonActive: {
    backgroundColor: '#F52E8A',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.42)',
    shadowColor: '#ff398e',
    shadowOpacity: 0.55,
    shadowRadius: 12,
    elevation: 8,
  },

  modeText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '600',
  },

  matchInfoCard: {
    position: 'absolute',
    bottom: 100,
    left: 20,
    right: 20,
    backgroundColor:
      'rgba(0, 0, 0, 0.9)',
    borderRadius: 16,
    padding: 20,
    gap: 12,
  },

  closeButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor:
      'rgba(255, 107, 157, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  matchName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFF',
  },

  matchAge: {
    fontSize: 14,
    color: '#AAA',
    marginTop: 4,
  },

  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },

  matchBadge: {
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },

  matchBadgeText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFF',
  },

  sendMatchButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FF6B9D',
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginBottom: 4,
    shadowColor: '#FF6B9D',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 5,
  },

  sendMatchButtonSent: {
    backgroundColor: '#C06C84',
  },

  sendMatchText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
  },

  distanceSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },

  distanceText: {
    fontSize: 13,
    color: '#FFF',
  },

  reasonsTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FF6B9D',
    marginBottom: 6,
  },

  matchPercentageBar: {
    height: 8,
    backgroundColor:
      'rgba(255, 255, 255, 0.2)',
    borderRadius: 4,
    overflow: 'hidden',
  },

  matchPercentageFill: {
    height: '100%',
    borderRadius: 4,
  },

  matchPercentageText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FF6B9D',
    textAlign: 'center',
  },

  reasonsList: {
    gap: 6,
    marginTop: 12,
  },

  reasonText: {
    fontSize: 12,
    color: '#AAA',
  },

  interestZone: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 2.5,
    justifyContent: 'center',
    alignItems: 'center',
  },

  zoneName: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFF',
  },
});

export default RadarScreen;
