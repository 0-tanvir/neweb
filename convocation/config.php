<?php
/*
 * Site settings. To change something without editing this file, create
 * config.local.php next to it that returns an array with only the keys you want to override.
 */
return [
    // Used in e-mails (password reset links). No trailing slash.
    'site_url' => 'https://convocation.fcub.edu.bd',

    // Accounts and registration can only be created/submitted while this is true.
    // Turn it on after you have filled in the payment numbers below.
    'registration_open' => false,

    'fee_graduate' => 6000,
    'fee_guest'    => 1500,
    'max_guests'   => 2,

    'sessions' => ['2012-13', '2013-14', '2014-15', '2015-16', '2016-17', '2017-18',
                   '2018-19', '2019-20', '2020-21', '2021-22', '2022-23'],
    'gowns'    => ['XL', 'XXL'],

    // Payment numbers. QR images go in public/qr/ (file names below).
    'payment_methods' => [
        ['name' => 'bKash',  'number' => '', 'qr' => 'qr/bkash.png',  'color' => '#e2136e'],
        ['name' => 'Nagad',  'number' => '', 'qr' => 'qr/nagad.png',  'color' => '#f26522'],
        ['name' => 'Rocket', 'number' => '', 'qr' => 'qr/rocket.png', 'color' => '#8c3494'],
    ],

    // Who may create an account.
    //  'auto' : if you imported a graduates list (bin/admin.php import-graduates), only roll numbers on
    //           the list can sign up; with no list anyone can.
    //  true   : always require the list.   false: never require it.
    'require_graduate_list' => 'auto',
    // When the list is used, also require the typed name to match the list (ignores case and spacing).
    'graduate_name_match' => false,

    // E-mail: 'mail' uses the server's mail() function (works on most cPanel hosts); 'log' only writes
    // messages to storage/logs/mail.log (for testing).
    'mail' => ['mode' => 'mail', 'from' => 'no-reply@fcub.edu.bd'],

    // Set true ONLY if the site is behind a reverse proxy / CDN that sets X-Forwarded-For and
    // X-Forwarded-Proto correctly (e.g. Cloudflare, nginx in front of PHP-FPM on another host).
    'trust_proxy' => false,

    'photo_max_bytes' => 1048576, // 1 MB

    // Where the database and photos live. Must NOT be inside the public web folder.
    'storage' => __DIR__ . '/storage',

    // Local testing on http://localhost only. Never true on the live site.
    'dev' => false,
];
