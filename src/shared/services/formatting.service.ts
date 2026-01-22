import { Injectable } from '@nestjs/common';

/**
 * FormattingService provides data formatting utilities for all agents
 * Ensures consistent formatting behavior across the system
 */
@Injectable()
export class FormattingService {
  /**
   * Formats a date to ISO string format
   * @param date - The date to format
   * @returns Formatted date string
   */
  formatDate(date: Date): string {
    if (!(date instanceof Date) || isNaN(date.getTime())) {
      throw new Error('Invalid date provided');
    }
    return date.toISOString();
  }

  /**
   * Formats a date to a human-readable string
   * @param date - The date to format
   * @param locale - Locale for formatting (default: 'en-US')
   * @param options - Intl.DateTimeFormatOptions
   * @returns Formatted date string
   */
  formatDateHuman(
    date: Date,
    locale: string = 'en-US',
    options: Intl.DateTimeFormatOptions = {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    },
  ): string {
    if (!(date instanceof Date) || isNaN(date.getTime())) {
      throw new Error('Invalid date provided');
    }
    return new Intl.DateTimeFormat(locale, options).format(date);
  }

  /**
   * Formats a number as currency
   * @param amount - The amount to format
   * @param currency - Currency code (default: 'USD')
   * @param locale - Locale for formatting (default: 'en-US')
   * @returns Formatted currency string
   */
  formatCurrency(
    amount: number,
    currency: string = 'USD',
    locale: string = 'en-US',
  ): string {
    if (typeof amount !== 'number' || isNaN(amount)) {
      throw new Error('Invalid amount provided');
    }

    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currency,
    }).format(amount);
  }

  /**
   * Formats a number with specified decimal places
   * @param value - The number to format
   * @param decimals - Number of decimal places (default: 2)
   * @param locale - Locale for formatting (default: 'en-US')
   * @returns Formatted number string
   */
  formatNumber(
    value: number,
    decimals: number = 2,
    locale: string = 'en-US',
  ): string {
    if (typeof value !== 'number' || isNaN(value)) {
      throw new Error('Invalid number provided');
    }

    return new Intl.NumberFormat(locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(value);
  }

  /**
   * Formats a percentage value
   * @param value - The decimal value to format as percentage (0.1 = 10%)
   * @param decimals - Number of decimal places (default: 1)
   * @param locale - Locale for formatting (default: 'en-US')
   * @returns Formatted percentage string
   */
  formatPercentage(
    value: number,
    decimals: number = 1,
    locale: string = 'en-US',
  ): string {
    if (typeof value !== 'number' || isNaN(value)) {
      throw new Error('Invalid percentage value provided');
    }

    return new Intl.NumberFormat(locale, {
      style: 'percent',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(value);
  }

  /**
   * Formats a phone number to a standard format
   * @param phoneNumber - The phone number to format
   * @param format - Format type ('us' | 'international')
   * @returns Formatted phone number string
   */
  formatPhoneNumber(
    phoneNumber: string,
    format: 'us' | 'international' = 'us',
  ): string {
    if (typeof phoneNumber !== 'string') {
      throw new Error('Phone number must be a string');
    }

    // Remove all non-digit characters
    const digits = phoneNumber.replace(/\D/g, '');

    if (format === 'us') {
      if (digits.length === 10) {
        return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
      } else if (digits.length === 11 && digits[0] === '1') {
        return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
      }
    } else if (format === 'international') {
      if (digits.length >= 10) {
        return `+${digits}`;
      }
    }

    throw new Error('Invalid phone number format');
  }

  /**
   * Capitalizes the first letter of each word in a string
   * @param text - The text to format
   * @returns Title case formatted string
   */
  formatTitleCase(text: string): string {
    if (typeof text !== 'string') {
      throw new Error('Text must be a string');
    }

    return text
      .toLowerCase()
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  /**
   * Formats a string to camelCase
   * @param text - The text to format
   * @returns camelCase formatted string
   */
  formatCamelCase(text: string): string {
    if (typeof text !== 'string') {
      throw new Error('Text must be a string');
    }

    return text
      .replace(/(?:^\w|[A-Z]|\b\w)/g, (word, index) => {
        return index === 0 ? word.toLowerCase() : word.toUpperCase();
      })
      .replace(/\s+/g, '');
  }

  /**
   * Formats a string to kebab-case
   * @param text - The text to format
   * @returns kebab-case formatted string
   */
  formatKebabCase(text: string): string {
    if (typeof text !== 'string') {
      throw new Error('Text must be a string');
    }

    return text
      .replace(/([a-z])([A-Z])/g, '$1-$2')
      .replace(/[\s_]+/g, '-')
      .toLowerCase();
  }

  /**
   * Truncates text to a specified length with ellipsis
   * @param text - The text to truncate
   * @param maxLength - Maximum length of the text
   * @param suffix - Suffix to add when truncated (default: '...')
   * @returns Truncated text
   */
  truncateText(
    text: string,
    maxLength: number,
    suffix: string = '...',
  ): string {
    if (typeof text !== 'string') {
      throw new Error('Text must be a string');
    }

    if (typeof maxLength !== 'number' || maxLength < 0) {
      throw new Error('Max length must be a non-negative number');
    }

    if (text.length <= maxLength) {
      return text;
    }

    return text.slice(0, maxLength - suffix.length) + suffix;
  }

  /**
   * Formats file size in human-readable format
   * @param bytes - Size in bytes
   * @param decimals - Number of decimal places (default: 2)
   * @returns Formatted file size string
   */
  formatFileSize(bytes: number, decimals: number = 2): string {
    if (typeof bytes !== 'number' || isNaN(bytes) || bytes < 0) {
      throw new Error('Bytes must be a non-negative number');
    }

    if (bytes === 0) return '0 Bytes';

    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return (
      parseFloat((bytes / Math.pow(k, i)).toFixed(decimals)) + ' ' + sizes[i]
    );
  }

  /**
   * Formats duration in milliseconds to human-readable format
   * @param milliseconds - Duration in milliseconds
   * @returns Formatted duration string
   */
  formatDuration(milliseconds: number): string {
    if (typeof milliseconds !== 'number' || milliseconds < 0) {
      throw new Error('Milliseconds must be a non-negative number');
    }

    const seconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) {
      return `${days}d ${hours % 24}h ${minutes % 60}m`;
    } else if (hours > 0) {
      return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
    } else if (minutes > 0) {
      return `${minutes}m ${seconds % 60}s`;
    } else if (seconds > 0) {
      return `${seconds}s`;
    } else {
      return `${milliseconds}ms`;
    }
  }

  /**
   * Formats an object to a JSON string with proper indentation
   * @param obj - The object to format
   * @param indent - Number of spaces for indentation (default: 2)
   * @returns Formatted JSON string
   */
  formatJSON(obj: any, indent: number = 2): string {
    try {
      return JSON.stringify(obj, null, indent);
    } catch (error) {
      throw new Error('Unable to format object as JSON');
    }
  }
}
