import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type AppLanguage = 'en' | 'mk';

const translations: Record<AppLanguage, Record<string, string>> = {
  en: {},
  mk: {
    'Settings': 'Поставки', 'Personalize your Amorvi': 'Прилагодете го Amorvi', 'Hello, {name}': 'Здраво, {name}',
    'Edit Profile': 'Уреди профил', 'PREFERENCES': 'ПРЕФЕРЕНЦИИ', 'Notifications': 'Известувања',
    'Matches and activity alerts': 'Известувања за совпаѓања и активност', 'New messages': 'Нови пораки',
    'Chat notification sounds': 'Звуци за известувања од разговори', 'ACCOUNT & PRIVACY': 'СМЕТКА И ПРИВАТНОСТ',
    'Account': 'Сметка', 'Manage account': 'Управувај со сметката', 'Privacy & Safety': 'Приватност и безбедност',
    'Control your profile visibility': 'Контролирајте ја видливоста на профилот', 'Language': 'Јазик',
    'App language': 'Јазик на апликацијата', 'SUPPORT': 'ПОДДРШКА', 'Help & Support': 'Помош и поддршка',
    'Terms & Policies': 'Услови и политики', 'Log Out': 'Одјави се', 'Choose language': 'Изберете јазик',
    'English': 'Англиски', 'Macedonian': 'Македонски', 'Cancel': 'Откажи',
    'Language changed': 'Јазикот е променет', 'The app language is now {language}.': 'Јазикот на апликацијата сега е {language}.',
    'Home': 'Почетна', 'Amorvi': 'Аморви', 'Radar': 'Радар', 'Chats': 'Разговори', 'Profile': 'Профил',
    'My profile': 'Мој профил', 'Dating intentions': 'Љубовни намери', 'About me': 'За мене', 'Interests': 'Интереси',
    'My photos': 'Мои фотографии', 'Manage ›': 'Управувај ›', 'Add interests': 'Додај интереси', 'Add photo': 'Додај фотографија',
    'Matches': 'Совпаѓања', 'Likes You': 'Те лајкнале', 'Edit profile': 'Уреди профил', 'Your profile': 'Твојот профил',
    'Stories': 'Приказни', 'Expires after 24 hours': 'Истекува по 24 часа', 'Your Story': 'Твоја приказна',
    'For You': 'За тебе', 'Nearby': 'Во близина', 'Following': 'Следени', 'No posts yet': 'Сè уште нема објави',
    'Create a text post to start the conversation.': 'Создај текстуална објава за да започнеш разговор.', 'Create Post': 'Создај објава',
    'Create a post': 'Создај објава', 'What would you like to share?': 'Што би сакале да споделите?', 'Post': 'Објави',
    'Recent conversations': 'Неодамнешни разговори', 'Search messages': 'Пребарај пораки', 'All': 'Сите', 'Unread': 'Непрочитани',
    'No unread messages': 'Нема непрочитани пораки', 'No conversations found': 'Нема разговори', 'Message...': 'Порака...',
    'Recent activity': 'Неодамнешна активност', 'Mark all read': 'Означи ги сите како прочитани',
    'You’re all caught up': 'Сè е прегледано', 'Connections': 'Поврзувања', 'Love': 'Љубов',
    'Friends': 'Пријатели', 'Events': 'Настани', 'People nearby': 'Луѓе во близина', 'Find friends nearby': 'Најди пријатели во близина',
    'Use my location': 'Користи ја мојата локација', 'All interests': 'Сите интереси', 'View profile': 'Види профил',
    'Pass': 'Прескокни', 'Like': 'Лајк', 'Connect': 'Поврзи се', 'Save Changes': 'Зачувај промени',
    'Name': 'Име', 'Age': 'Возраст', 'City': 'Град', 'Bio': 'За мене', 'Save': 'Зачувај', 'Dating': 'Запознавање',
    'Your conversations': 'Твоите разговори', 'Chats are offline': 'Разговорите се недостапни',
    'The chat service is unavailable right now. Try refreshing in a moment.': 'Услугата за разговори моментално не е достапна. Обиди се повторно подоцна.',
    'Refresh chats': 'Освежи разговори', 'Try another name or message.': 'Пробај друго име или порака.',
    'When you connect with someone, your conversation will show up here.': 'Кога ќе се поврзеш со некого, разговорот ќе се појави тука.',
    'Start a conversation': 'Започни разговор', 'Add your city': 'Додај го твојот град',
    'They liked you. Like back to match.': 'Те лајкнале. Лајкни назад за совпаѓање.',
    'No likes to show': 'Нема лајкови за прикажување', 'Search likes...': 'Пребарај лајкови...', 'Like back': 'Лајкни назад',
    'No connections found': 'Нема поврзувања', 'People you’ve connected with.': 'Луѓето со кои си се поврзал.',
    'No nearby profiles match these filters. Try another interest or refresh.': 'Нема профили во близина што одговараат на филтрите. Пробај друг интерес или освежи.',
    'No nearby profiles. Set your location and try again.': 'Нема профили во близина. Постави ја локацијата и обиди се повторно.',
    'Refresh': 'Освежи', 'Could not save your language preference. Please try again.': 'Јазикот не можеше да се зачува. Обиди се повторно.',
    'Create a story': 'Создај приказна', 'New': 'Ново', 'No comments yet.': 'Сè уште нема коментари.', 'Write a comment...': 'Напиши коментар...',
    'Search connections': 'Пребарај поврзувања', 'Add a short bio to your profile.': 'Додај краток опис во профилот.',
    'No extra profile details.': 'Нема дополнителни детали за профилот.', 'Add your dating intentions': 'Додај ги твоите љубовни намери',
    'No unread updates': 'Нема непрочитани известувања', 'unread updates': 'непрочитани известувања',
    'Loading': 'Се вчитува', 'Go back': 'Назад', 'Live': 'Во живо',
    'Make it yours': 'Прилагоди го профилот', 'Photos': 'Фотографии', 'Basic info': 'Основни информации',
    'Work & education': 'Работа и образование', 'Lifestyle': 'Начин на живот', 'Job title': 'Работна позиција',
    'Education': 'Образование', 'Daily routine': 'Дневна рутина', 'Additional info': 'Дополнителни информации',
    'Save profile': 'Зачувај профил', 'Choose up to six photos for your profile.': 'Избери најмногу шест фотографии за профилот.',
    'Tap an interest to remove it.': 'Допрете интерес за да го отстраните.', 'Add an interest': 'Додај интерес',
    'Long-term relationship': 'Долгорочна врска', 'Something casual': 'Нешто лежерно', 'Friendship': 'Пријателство',
    'Discover': 'Откриј', 'Interested': 'Заинтересиран/а', 'Discover your connection': 'Откриј ја твојата поврзаност',
    'People near you': 'Луѓе во твоја близина', 'Change': 'Промени', 'Try again': 'Обиди се повторно',
    'No profiles nearby': 'Нема профили во близина', 'No saved profiles yet': 'Сè уште нема зачувани профили',
    'No likes yet': 'Сè уште нема лајкови', 'Could not load profiles': 'Профилите не можеа да се вчитаат',
    'Try changing your location or check back soon.': 'Промени ја локацијата или обиди се повторно подоцна.',
    'Profiles you save will appear here.': 'Зачуваните профили ќе се појават тука.',
    'When someone likes you, you’ll see them here.': 'Кога некој ќе те лајкне, ќе се појави тука.',
    'Say hello and start a conversation.': 'Поздрави и започни разговор.',
  },
};

type LanguageContextValue = {
  language: AppLanguage;
  setLanguage: (language: AppLanguage) => Promise<void>;
  t: (text: string, values?: Record<string, string>) => string;
};

const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  setLanguage: async () => {},
  t: text => text,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>('en');

  useEffect(() => {
    AsyncStorage.getItem('appLanguage')
      .then(value => {
        if (value === 'en' || value === 'mk') setLanguageState(value);
      })
      .catch(() => {});
  }, []);

  const setLanguage = async (nextLanguage: AppLanguage) => {
    await AsyncStorage.setItem('appLanguage', nextLanguage);
    setLanguageState(nextLanguage);
  };

  const value = useMemo<LanguageContextValue>(() => ({
    language,
    setLanguage,
    t: (text, replacements = {}) => {
      let translated = translations[language][text] ?? text;
      Object.entries(replacements).forEach(([key, replacement]) => {
        translated = translated.replace(`{${key}}`, replacement);
      });
      return translated;
    },
  }), [language]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export const useLanguage = () => useContext(LanguageContext);
