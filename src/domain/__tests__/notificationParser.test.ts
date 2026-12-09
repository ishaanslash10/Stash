import {
  normalizeMerchantKey,
  parseIndianTransactionNotification,
} from '../notificationParser';

const BASE_TIME_MS = Date.UTC(2026, 11, 6, 10, 2, 0); // 2026-12-06T10:02:00Z

describe('parseIndianTransactionNotification', () => {
  it('parses GPay UPI payment notification into EXPENSE with food category hint', () => {
    const parsed = parseIndianTransactionNotification({
      sourcePackage: 'com.google.android.apps.nbu.paisa.user',
      title: 'Google Pay',
      text: 'Paid ₹250.00 to Swiggy',
      timestampMs: BASE_TIME_MS,
    });

    expect(parsed).not.toBeNull();
    expect(parsed!.sourceApp).toBe('Google Pay');
    expect(parsed!.parsedType).toBe('EXPENSE');
    expect(parsed!.parsedAmountPaise).toBe(25000);
    expect(parsed!.parsedMerchant).toBe('Swiggy');
    expect(parsed!.suggestedCategoryId).toBe('cat-food');
  });

  it('parses PhonePe P2P debit and Paytm receipt accurately', () => {
    const sent = parseIndianTransactionNotification({
      sourcePackage: 'com.phonepe.app',
      text: 'Sent Rs. 1,200 to Rahul Sharma',
      timestampMs: BASE_TIME_MS,
    });
    expect(sent).not.toBeNull();
    expect(sent!.sourceApp).toBe('PhonePe');
    expect(sent!.parsedType).toBe('EXPENSE');
    expect(sent!.parsedAmountPaise).toBe(120000);
    expect(sent!.parsedMerchant).toBe('Rahul Sharma');
    expect(sent!.suggestedCategoryId).toBe('cat-other');

    const received = parseIndianTransactionNotification({
      sourcePackage: 'net.one97.paytm',
      text: 'Received ₹500 from Amit',
      timestampMs: BASE_TIME_MS,
    });
    expect(received).not.toBeNull();
    expect(received!.sourceApp).toBe('Paytm');
    expect(received!.parsedType).toBe('INCOME');
    expect(received!.parsedAmountPaise).toBe(50000);
    expect(received!.parsedMerchant).toBe('Amit');
    expect(received!.suggestedCategoryId).toBe('cat-other');
  });

  it('parses HDFC debit SMS with VPA and ICICI salary credit SMS', () => {
    const bankDebit = parseIndianTransactionNotification({
      sourcePackage: 'HDFCBK',
      text: 'Rs.450.00 debited from A/c **1234 on 06-12-26 to VPA zomato@okaxis',
      timestampMs: BASE_TIME_MS,
    });
    expect(bankDebit).not.toBeNull();
    expect(bankDebit!.sourceApp).toBe('HDFC Bank');
    expect(bankDebit!.parsedType).toBe('EXPENSE');
    expect(bankDebit!.parsedAmountPaise).toBe(45000);
    expect(bankDebit!.parsedMerchant).toBe('Zomato');
    expect(bankDebit!.suggestedCategoryId).toBe('cat-food');

    const bankCredit = parseIndianTransactionNotification({
      sourcePackage: 'ICICIB',
      text: 'INR 15,000.00 credited to A/c XX5678',
      timestampMs: BASE_TIME_MS,
    });
    expect(bankCredit).not.toBeNull();
    expect(bankCredit!.sourceApp).toBe('ICICI Bank');
    expect(bankCredit!.parsedType).toBe('INCOME');
    expect(bankCredit!.parsedAmountPaise).toBe(1500000);
    expect(bankCredit!.parsedMerchant).toBe('Bank Credit');
    expect(bankCredit!.suggestedCategoryId).toBe('cat-other');

    const salaryCredit = parseIndianTransactionNotification({
      sourcePackage: 'SBIINB',
      text: 'INR 85,000.00 credited to A/c XX5678 Info: SALARY ACME CORP',
      timestampMs: BASE_TIME_MS,
    });
    expect(salaryCredit).not.toBeNull();
    expect(salaryCredit!.parsedType).toBe('INCOME');
    expect(salaryCredit!.parsedAmountPaise).toBe(8500000);
    expect(salaryCredit!.suggestedCategoryId).toBe('cat-salary');
  });

  it('treats "debited from A/c ... credited to VPA ..." SMS as EXPENSE', () => {
    const parsed = parseIndianTransactionNotification({
      sourcePackage: 'AXISBK',
      text: 'Rs. 320.50 debited from A/c **4421 and credited to uberindia@ybl',
      timestampMs: BASE_TIME_MS,
    });

    expect(parsed).not.toBeNull();
    expect(parsed!.parsedType).toBe('EXPENSE');
    expect(parsed!.parsedAmountPaise).toBe(32050);
    expect(parsed!.suggestedCategoryId).toBe('cat-travel');
  });

  it('parses Bank of Baroda Dr./Cr. UPI debit SMS with sender prefix, Ref, AvlBal, and aggregator VPA', () => {
    const withPrefix = parseIndianTransactionNotification({
      sourcePackage: 'com.google.android.apps.messaging',
      text: 'JD-BOBSMS-S: Rs.78.59 Dr. from A/C XXXXXX1677 and Cr. to zomato.eternaltsp.payu@hdfcbank. Ref:670828205037. AvlBal:Rs.1234.56',
      timestampMs: BASE_TIME_MS,
    });

    expect(withPrefix).not.toBeNull();
    expect(withPrefix!.sourceApp).toBe('Bank of Baroda');
    expect(withPrefix!.parsedType).toBe('EXPENSE');
    expect(withPrefix!.parsedAmountPaise).toBe(7859);
    expect(withPrefix!.parsedMerchant).toBe('Zomato');
    expect(withPrefix!.normalizedMerchantKey).toBe('zomato');
    expect(withPrefix!.utr).toBe('670828205037');
    expect(withPrefix!.suggestedCategoryId).toBe('cat-food');

    const withTitleHeader = parseIndianTransactionNotification({
      sourcePackage: 'com.google.android.apps.messaging',
      title: 'JD-BOBSMS-S',
      text: 'Rs.78.59 Dr. from A/C XXXXXX1677 and Cr. to zomato.eternaltsp.payu@hdfcbank. Ref:670828205037. AvlBal:Rs.1234.56',
      timestampMs: BASE_TIME_MS,
    });

    expect(withTitleHeader).not.toBeNull();
    expect(withTitleHeader!.sourceApp).toBe('Bank of Baroda');
    expect(withTitleHeader!.parsedType).toBe('EXPENSE');
    expect(withTitleHeader!.parsedAmountPaise).toBe(7859);
    expect(withTitleHeader!.parsedMerchant).toBe('Zomato');
    expect(withTitleHeader!.utr).toBe('670828205037');
    expect(withTitleHeader!.fingerprint).toBe(withPrefix!.fingerprint);
  });

  it('parses standalone Cr./Cr and Dr./Dr SMS formats into INCOME and EXPENSE accurately', () => {
    const bobCredit = parseIndianTransactionNotification({
      sourcePackage: 'com.google.android.apps.messaging',
      title: 'JD-BOBSMS-S',
      text: 'Rs.500.00 Cr. to A/C XXXXXX1677. Ref:670828205038. AvlBal:Rs.1734.56',
      timestampMs: BASE_TIME_MS,
    });

    expect(bobCredit).not.toBeNull();
    expect(bobCredit!.sourceApp).toBe('Bank of Baroda');
    expect(bobCredit!.parsedType).toBe('INCOME');
    expect(bobCredit!.parsedAmountPaise).toBe(50000);
    expect(bobCredit!.parsedMerchant).toBe('Bank Credit');
    expect(bobCredit!.utr).toBe('670828205038');
    expect(bobCredit!.suggestedCategoryId).toBe('cat-other');

    const bobCreditFromSender = parseIndianTransactionNotification({
      sourcePackage: 'JD-BOBSMS-S',
      text: 'Rs.500.00 Cr. to A/C XXXXXX1677 from rahul.sharma@oksbi. Ref:670828205039. AvlBal:Rs.1734.56',
      timestampMs: BASE_TIME_MS,
    });

    expect(bobCreditFromSender).not.toBeNull();
    expect(bobCreditFromSender!.sourceApp).toBe('Bank of Baroda');
    expect(bobCreditFromSender!.parsedType).toBe('INCOME');
    expect(bobCreditFromSender!.parsedAmountPaise).toBe(50000);
    expect(bobCreditFromSender!.parsedMerchant).toBe('Rahul Sharma');
    expect(bobCreditFromSender!.utr).toBe('670828205039');

    const noDotsDebit = parseIndianTransactionNotification({
      sourcePackage: 'BOBSMS',
      text: 'Rs.120 Dr from A/C XXXXXX1677 and Cr to swiggy@okicici Ref:670828205040',
      timestampMs: BASE_TIME_MS,
    });

    expect(noDotsDebit).not.toBeNull();
    expect(noDotsDebit!.parsedType).toBe('EXPENSE');
    expect(noDotsDebit!.parsedAmountPaise).toBe(12000);
    expect(noDotsDebit!.parsedMerchant).toBe('Swiggy');
    expect(noDotsDebit!.utr).toBe('670828205040');

    const noDotsCredit = parseIndianTransactionNotification({
      sourcePackage: 'BOBSMS',
      text: 'Rs.500 Cr to A/C XXXXXX1677',
      timestampMs: BASE_TIME_MS,
    });

    expect(noDotsCredit).not.toBeNull();
    expect(noDotsCredit!.parsedType).toBe('INCOME');
    expect(noDotsCredit!.parsedAmountPaise).toBe(50000);
    expect(noDotsCredit!.parsedMerchant).toBe('Bank Credit');
  });

  it('prevents sender prefixes, Ref tokens, honorifics, and Cr. Card copy from misclassifying or corrupting extraction', () => {
    const numericPrefix = parseIndianTransactionNotification({
      sourcePackage: 'com.google.android.apps.messaging',
      text: 'JD-RS999-S: Rs.78.59 Dr. from A/C XXXXXX1677 and Cr. to swiggy.bundl.payu@hdfcbank. Ref:670828205041. AvlBal:Rs.1234.56',
      timestampMs: BASE_TIME_MS,
    });
    expect(numericPrefix).not.toBeNull();
    expect(numericPrefix!.parsedAmountPaise).toBe(7859);
    expect(numericPrefix!.parsedMerchant).toBe('Swiggy');
    expect(numericPrefix!.utr).toBe('670828205041');

    const doctorIncome = parseIndianTransactionNotification({
      sourcePackage: 'com.google.android.apps.nbu.paisa.user',
      title: 'Dr. Sharma',
      text: 'Received ₹500',
      timestampMs: BASE_TIME_MS,
    });
    expect(doctorIncome).not.toBeNull();
    expect(doctorIncome!.parsedType).toBe('INCOME');
    expect(doctorIncome!.parsedAmountPaise).toBe(50000);
    expect(doctorIncome!.parsedMerchant).toBe('Dr. Sharma');

    const crCardPayment = parseIndianTransactionNotification({
      sourcePackage: 'HDFCBK',
      text: 'HDFC Cr. Card payment of Rs. 1,500 to Amazon',
      timestampMs: BASE_TIME_MS,
    });
    expect(crCardPayment).not.toBeNull();
    expect(crCardPayment!.parsedType).toBe('EXPENSE');
    expect(crCardPayment!.parsedAmountPaise).toBe(150000);
    expect(crCardPayment!.parsedMerchant).toBe('Amazon');

    const balanceOnly = parseIndianTransactionNotification({
      sourcePackage: 'BOBSMS',
      text: 'Your A/C XXXXXX1677 AvlBal:Rs.1234.56 Cr',
      timestampMs: BASE_TIME_MS,
    });
    expect(balanceOnly).toBeNull();
  });

  it('produces identical source-agnostic fingerprint across UPI app and bank SMS in same 5-min window', () => {
    const gpayAlert = parseIndianTransactionNotification({
      sourcePackage: 'com.google.android.apps.nbu.paisa.user',
      text: 'Paid ₹450.00 to Zomato',
      timestampMs: BASE_TIME_MS,
    });
    const bankSms = parseIndianTransactionNotification({
      sourcePackage: 'AD-HDFCBK-S',
      text: 'Rs.450.00 debited from A/c **1234 on 06-12-26 to VPA zomato@okaxis',
      timestampMs: BASE_TIME_MS + 45_000, // 45s later, same 5-minute window
    });

    expect(gpayAlert).not.toBeNull();
    expect(bankSms).not.toBeNull();
    expect(gpayAlert!.fingerprint).toBe(bankSms!.fingerprint);
  });

  it('differentiates fingerprints when distinct UTRs or separate 5-minute windows occur', () => {
    const txn1 = parseIndianTransactionNotification({
      sourcePackage: 'com.phonepe.app',
      text: 'Paid ₹100.00 to Swiggy Ref No 432100001111',
      timestampMs: BASE_TIME_MS,
    });
    const txn2 = parseIndianTransactionNotification({
      sourcePackage: 'com.phonepe.app',
      text: 'Paid ₹100.00 to Swiggy Ref No 432100002222',
      timestampMs: BASE_TIME_MS,
    });
    const txnNextWindow = parseIndianTransactionNotification({
      sourcePackage: 'com.phonepe.app',
      text: 'Paid ₹100.00 to Swiggy',
      timestampMs: BASE_TIME_MS + 6 * 60 * 1000,
    });

    expect(txn1!.utr).toBe('432100001111');
    expect(txn2!.utr).toBe('432100002222');
    expect(txn1!.fingerprint).not.toBe(txn2!.fingerprint);
    expect(txn1!.fingerprint).not.toBe(txnNextWindow!.fingerprint);
  });

  it('strictly ignores OTPs, failed transactions, reversals, mandates, and promotional alerts', () => {
    const noiseSamples = [
      'Your OTP for transaction of Rs. 500 at Amazon is 482910',
      '123456 is your one time password for HDFC NetBanking',
      'Verification code 889911 to link PhonePe',
      'Payment of Rs. 1,200 to Flipkart failed due to network error',
      'Transaction of ₹450 at Uber was declined by your bank',
      'Transaction of Rs. 600 at BigBasket unsuccessful',
      'Rs. 250.00 reversed from A/c **1234',
      'Upcoming AutoPay mandate of Rs. 499 to Netflix will be debited on 10 Dec',
      'Rahul requested ₹500 on Google Pay',
      'Get cashback up to Rs. 500 on your next Zomato order! Offer valid today',
      'Win voucher worth ₹1,000 on recharge!',
    ];

    for (const sample of noiseSamples) {
      expect(
        parseIndianTransactionNotification({
          sourcePackage: 'HDFCBK',
          text: sample,
          timestampMs: BASE_TIME_MS,
        })
      ).toBeNull();
    }
  });

  it('keeps genuine refund reversed wording when refund is explicitly mentioned', () => {
    const refundAlert = parseIndianTransactionNotification({
      sourcePackage: 'in.amazon.mShop.android.shopping',
      text: 'Refund of Rs. 499.00 credited from Amazon Pay (reversed charge)',
      timestampMs: BASE_TIME_MS,
    });

    expect(refundAlert).not.toBeNull();
    expect(refundAlert!.sourceApp).toBe('Amazon Pay');
    expect(refundAlert!.parsedType).toBe('INCOME');
    expect(refundAlert!.parsedAmountPaise).toBe(49900);
  });

  it('maps keyword hints accurately across all starter expense categories', () => {
    expect(
      parseIndianTransactionNotification({ sourcePackage: 'com.phonepe.app', text: 'Paid ₹180 to Uber India', timestampMs: BASE_TIME_MS })!.suggestedCategoryId
    ).toBe('cat-travel');
    expect(
      parseIndianTransactionNotification({ sourcePackage: 'com.phonepe.app', text: 'Paid ₹799 to Amazon', timestampMs: BASE_TIME_MS })!.suggestedCategoryId
    ).toBe('cat-shopping');
    expect(
      parseIndianTransactionNotification({ sourcePackage: 'com.phonepe.app', text: 'Paid ₹599 to Airtel Broadband', timestampMs: BASE_TIME_MS })!.suggestedCategoryId
    ).toBe('cat-bills');
    expect(
      parseIndianTransactionNotification({ sourcePackage: 'com.phonepe.app', text: 'Paid ₹350 to Apollo Pharmacy', timestampMs: BASE_TIME_MS })!.suggestedCategoryId
    ).toBe('cat-health');
    expect(
      parseIndianTransactionNotification({ sourcePackage: 'com.phonepe.app', text: 'Paid ₹199 to Spotify', timestampMs: BASE_TIME_MS })!.suggestedCategoryId
    ).toBe('cat-ent');
  });

  it('normalizes VPA and company suffixes identically', () => {
    expect(normalizeMerchantKey('zomato@okaxis')).toBe('zomato');
    expect(normalizeMerchantKey('Zomato India Pvt Ltd')).toBe('zomato');
    expect(normalizeMerchantKey('rahul.sharma@oksbi')).toBe('rahulsharma');
    expect(normalizeMerchantKey('Rahul Sharma')).toBe('rahulsharma');
  });
});
