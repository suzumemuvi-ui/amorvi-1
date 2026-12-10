#import <AVFoundation/AVFoundation.h>
#import <React/RCTBridgeModule.h>
#import <UserNotifications/UserNotifications.h>

@interface ChatNotificationSound : NSObject <RCTBridgeModule>
@property(nonatomic, strong) AVAudioPlayer *player;
@end

@implementation ChatNotificationSound

RCT_EXPORT_MODULE();

- (dispatch_queue_t)methodQueue
{
  return dispatch_get_main_queue();
}

RCT_EXPORT_METHOD(play)
{
  NSURL *soundURL = [[NSBundle mainBundle] URLForResource:@"chat_message" withExtension:@"wav"];
  if (soundURL == nil) {
    return;
  }

  NSError *error = nil;
  self.player = [[AVAudioPlayer alloc] initWithContentsOfURL:soundURL error:&error];
  if (error != nil || self.player == nil) {
    return;
  }

  self.player.volume = 0.72;
  [self.player prepareToPlay];
  [self.player play];
}

RCT_REMAP_METHOD(requestProximityPermission,
                 requestProximityPermissionWithResolver:(RCTPromiseResolveBlock)resolve
                 rejecter:(RCTPromiseRejectBlock)reject)
{
  UNUserNotificationCenter *center = [UNUserNotificationCenter currentNotificationCenter];
  [center requestAuthorizationWithOptions:(UNAuthorizationOptionAlert | UNAuthorizationOptionSound | UNAuthorizationOptionBadge)
                        completionHandler:^(BOOL granted, NSError * _Nullable error) {
    if (error != nil) {
      reject(@"PROXIMITY_NOTIFICATION_PERMISSION", error.localizedDescription, error);
      return;
    }
    resolve(@(granted));
  }];
}

RCT_EXPORT_METHOD(showProximity:(NSString *)identifier title:(NSString *)title body:(NSString *)body)
{
  UNMutableNotificationContent *content = [UNMutableNotificationContent new];
  content.title = title;
  content.body = body;
  content.sound = [UNNotificationSound defaultSound];
  UNNotificationRequest *request = [UNNotificationRequest requestWithIdentifier:identifier
                                                                         content:content
                                                                         trigger:nil];
  [[UNUserNotificationCenter currentNotificationCenter] addNotificationRequest:request withCompletionHandler:nil];
}

@end
