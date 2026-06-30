/// <reference lib="webworker" />
import browser from 'webextension-polyfill';
import { initRouter } from './router';

// Register Port + runtime message handlers for summary + availability requests.
initRouter();

browser.runtime.onInstalled.addListener((details) => {
  console.debug('[RateMyProf+] installed:', details.reason);
});

export {};
