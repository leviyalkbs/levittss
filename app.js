/* ============================================
   LEVI TOPUP STORE - MAIN APPLICATION
   Appwrite Backend | Cyberpunk UI
   ============================================ */

// ============================================
// CONFIGURATION - UPDATE THESE WITH YOUR APPWRITE DETAILS
// ============================================
const CONFIG = {
    APPWRITE_ENDPOINT: 'https://sgp.cloud.appwrite.io/v1', // Change if self-hosted
    APPWRITE_PROJECT: 'levitopupstorebs', // Replace with your Project ID
    DATABASE_ID: 'levits',       // Replace with your Database ID
    ORDERS_COLLECTION: 'orders',           // Replace with your Collection ID
    USERS_COLLECTION: 'user',             // Replace with your Collection ID
    BUCKET_ID: 'receipts',               // Replace with your Storage Bucket ID
    ADMIN_EMAIL: 'levitopupstorebs@gmail.com',
    ADMIN_WHATSAPP: '94753461574'
};

// ============================================
// APPWRITE SDK INITIALIZATION
// ============================================
let client, account, databases, storage, avatars;
let currentUser = null;
let phoneUserId = null;

function initAppwrite() {
    client = new Appwrite.Client();
    client
        .setEndpoint(CONFIG.APPWRITE_ENDPOINT)
        .setProject(CONFIG.APPWRITE_PROJECT);

    account = new Appwrite.Account(client);
    databases = new Appwrite.Databases(client);
    storage = new Appwrite.Storage(client);
    avatars = new Appwrite.Avatars(client);
}

// ============================================
// AUDIO / SOUND EFFECTS
// ============================================
const AudioSys = {
    ctx: null,
    init() {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        }
    },
    playTone(freq, type, duration, vol = 0.1) {
        this.init();
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        gain.gain.setValueAtTime(vol, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    },
    hover() { this.playTone(800, 'sine', 0.08, 0.05); },
    click() { this.playTone(1200, 'square', 0.1, 0.08); },
    success() {
        this.playTone(523, 'sine', 0.15, 0.1);
        setTimeout(() => this.playTone(659, 'sine', 0.15, 0.1), 100);
        setTimeout(() => this.playTone(784, 'sine', 0.2, 0.1), 200);
    },
    error() { this.playTone(200, 'sawtooth', 0.3, 0.08); },
    addToCart() {
        this.playTone(600, 'sine', 0.1, 0.08);
        setTimeout(() => this.playTone(900, 'sine', 0.15, 0.08), 80);
    }
};

// ============================================
// TOAST NOTIFICATIONS
// ============================================
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const icons = { success: 'fa-check-circle', error: 'fa-exclamation-circle', warning: 'fa-exclamation-triangle', info: 'fa-info-circle' };
    toast.innerHTML = `<i class="fas ${icons[type] || icons.info}"></i><span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

// ============================================
// CART SYSTEM
// ============================================
const Cart = {
    items: [],
    add(product) {
        const existing = this.items.find(i => i.id === product.id);
        if (existing) {
            existing.qty++;
        } else {
            this.items.push({ ...product, qty: 1 });
        }
        this.save();
        this.render();
        AudioSys.addToCart();
        showToast(`${product.name} added to cart!`, 'success');
        document.getElementById('cart-sidebar').classList.add('open');
        document.getElementById('cart-overlay').classList.add('active');
    },
    remove(id) {
        this.items = this.items.filter(i => i.id !== id);
        this.save();
        this.render();
        AudioSys.click();
    },
    updateQty(id, delta) {
        const item = this.items.find(i => i.id === id);
        if (item) {
            item.qty += delta;
            if (item.qty <= 0) this.remove(id);
            else { this.save(); this.render(); AudioSys.click(); }
        }
    },
    clear() {
        this.items = [];
        this.save();
        this.render();
    },
    getTotal() {
        return this.items.reduce((sum, i) => sum + (i.price * i.qty), 0);
    },
    save() {
        localStorage.setItem('levi_cart', JSON.stringify(this.items));
    },
    load() {
        const saved = localStorage.getItem('levi_cart');
        if (saved) this.items = JSON.parse(saved);
        this.render();
    },
    render() {
        const container = document.getElementById('cart-items');
        const countBadge = document.getElementById('cart-count');
        const totalEl = document.getElementById('cart-total-price');

        countBadge.textContent = this.items.reduce((sum, i) => sum + i.qty, 0);
        totalEl.textContent = this.getTotal().toLocaleString() + ' LKR';

        if (this.items.length === 0) {
            container.innerHTML = `
                <div class="cart-empty">
                    <i class="fas fa-shopping-basket"></i>
                    <p>Your cart is empty</p>
                    <p style="font-size:0.85rem; margin-top:5px;">Add some gold packs!</p>
                </div>`;
            return;
        }

        container.innerHTML = this.items.map(item => `
            <div class="cart-item">
                <div class="cart-item-header">
                    <span class="cart-item-name">${item.name}</span>
                    <span class="cart-item-price">${(item.price * item.qty).toLocaleString()} LKR</span>
                </div>
                <div class="cart-item-controls">
                    <button class="qty-btn" onclick="Cart.updateQty('${item.id}', -1)"><i class="fas fa-minus"></i></button>
                    <span class="cart-item-qty">${item.qty}</span>
                    <button class="qty-btn" onclick="Cart.updateQty('${item.id}', 1)"><i class="fas fa-plus"></i></button>
                    <button class="remove-btn" onclick="Cart.remove('${item.id}')">
                        <i class="fas fa-trash"></i> Remove
                    </button>
                </div>
            </div>
        `).join('');
    }
};

// ============================================
// PRODUCTS DATA
// ============================================
const PRODUCTS = {
    gold: [
        { id: 'g105', name: '105 GOLD PACK', price: 280, desc: 'Starter pack for new players', icon: 'fa-coins' },
        { id: 'g210', name: '210 GOLD PACK', price: 560, desc: 'Double the gold, double the fun', icon: 'fa-coins' },
        { id: 'g320', name: '320 GOLD PACK', price: 800, desc: 'Popular choice for regulars', icon: 'fa-coins' },
        { id: 'g540', name: '540 GOLD PACK', price: 1300, desc: 'Serious gamers pack', icon: 'fa-coins' },
        { id: 'g1100', name: '1100 GOLD PACK', price: 2500, desc: 'Mega gold bundle', icon: 'fa-gem' },
        { id: 'g2260', name: '2260 GOLD PACK', price: 5200, desc: 'Ultimate gold stash', icon: 'fa-gem' },
        { id: 'g5800', name: '5800 GOLD PACK', price: 12600, desc: 'Legendary tier package', icon: 'fa-crown' }
    ],
    other: [
        { id: 'p-level', name: 'LEVEL UP PASS', price: 580, desc: 'Unlock exclusive level rewards', icon: 'fa-level-up-alt' },
        { id: 'p-elite', name: 'STRIKER PASS ELITE', price: 1100, desc: 'Elite striker benefits', icon: 'fa-fire' },
        { id: 'p-premium', name: 'STRIKER PASS PREMIUM', price: 2500, desc: 'Premium striker experience', icon: 'fa-star' }
    ]
};

// ============================================
// UI RENDERING
// ============================================
function renderProducts() {
    const goldContainer = document.getElementById('gold-packs');
    const otherContainer = document.getElementById('other-packs');

    const createCard = (p) => `
        <div class="package-card">
            <div class="package-badge">INSTANT</div>
            <div class="package-icon"><i class="fas ${p.icon}"></i></div>
            <h4 class="package-name">${p.name}</h4>
            <p class="package-desc">${p.desc}</p>
            <div class="package-price">${p.price.toLocaleString()} LKR</div>
            <button class="add-to-cart-btn" onclick="Cart.add({id:'${p.id}',name:'${p.name}',price:${p.price}})">
                <i class="fas fa-cart-plus"></i> ADD TO CART
            </button>
        </div>
    `;

    goldContainer.innerHTML = PRODUCTS.gold.map(createCard).join('');
    otherContainer.innerHTML = PRODUCTS.other.map(createCard).join('');
}

// ============================================
// AUTHENTICATION
// ============================================
const Auth = {
    async checkSession() {
        try {
            const user = await account.get();
            currentUser = user;
            this.updateUI(user);
            return user;
        } catch (e) {
            currentUser = null;
            this.updateUI(null);
            return null;
        }
    },
    updateUI(user) {
        const loginBtn = document.getElementById('login-btn');
        const userMenu = document.getElementById('user-menu');
        const navDashboard = document.getElementById('nav-dashboard');
        const authSection = document.getElementById('auth-section');

        if (user) {
            loginBtn.style.display = 'none';
            userMenu.style.display = 'flex';
            navDashboard.style.display = 'block';
            document.getElementById('user-name').textContent = user.name || 'Gamer';

            // Avatar
            const avatarUrl = user.prefs?.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name || 'G')}&background=ff00ff&color=fff`;
            document.getElementById('user-avatar').src = avatarUrl;

            // Dashboard data
            document.getElementById('dash-name').textContent = user.name || 'Gamer';
            document.getElementById('dash-email').innerHTML = `<i class="fas fa-envelope"></i> ${user.email || 'N/A'}`;
            document.getElementById('dash-phone').innerHTML = `<i class="fas fa-phone"></i> ${user.phone || 'N/A'}`;
            document.getElementById('dash-avatar').src = avatarUrl;

            this.loadUserData(user.$id);
        } else {
            loginBtn.style.display = 'block';
            userMenu.style.display = 'none';
            navDashboard.style.display = 'none';
        }
    },
    async login(email, password) {
        try {
            await account.createEmailPasswordSession(email, password);
            const user = await this.checkSession();
            AudioSys.success();
            showToast('Welcome back, ' + (user.name || 'Gamer') + '!', 'success');
            app.closeAuthModal();
            return user;
        } catch (e) {
            AudioSys.error();
            showToast(e.message || 'Login failed', 'error');
            throw e;
        }
    },
    async register(name, email, password, phone) {
        try {
            const user = await account.create('unique()', email, password, name);
            // Update phone in prefs if needed (Appwrite stores phone separately)
            await account.updatePrefs({ phone: phone, avatar: '' });
            await this.login(email, password);
            AudioSys.success();
            showToast('Account created successfully!', 'success');
            return user;
        } catch (e) {
            AudioSys.error();
            showToast(e.message || 'Registration failed', 'error');
            throw e;
        }
    },
    async loginWithGoogle() {
        try {
            account.createOAuth2Session('google', window.location.href, window.location.href);
        } catch (e) {
            showToast('Google login failed', 'error');
        }
    },
    async sendPhoneOTP(phone) {
        try {
            // Appwrite 15.x uses createPhoneToken
            const token = await account.createPhoneToken('unique()', phone);
            phoneUserId = token.userId;
            AudioSys.success();
            showToast('OTP sent to ' + phone, 'success');
            document.getElementById('phone-step-1').style.display = 'none';
            document.getElementById('phone-step-2').style.display = 'block';
        } catch (e) {
            AudioSys.error();
            showToast(e.message || 'Failed to send OTP', 'error');
        }
    },
    async verifyPhoneOTP(otp) {
        try {
            await account.createSession(phoneUserId, otp);
            const user = await this.checkSession();
            AudioSys.success();
            showToast('Phone login successful!', 'success');
            app.closeAuthModal();
            return user;
        } catch (e) {
            AudioSys.error();
            showToast(e.message || 'Invalid OTP', 'error');
        }
    },
    async logout() {
        try {
            await account.deleteSession('current');
            currentUser = null;
            this.updateUI(null);
            AudioSys.success();
            showToast('Logged out successfully', 'success');
            window.location.href = '#';
        } catch (e) {
            showToast('Logout failed', 'error');
        }
    },
    async loadUserData(userId) {
        // Load saved player ID
        const savedId = localStorage.getItem('levi_player_id_' + userId);
        if (savedId) {
            document.getElementById('player-id').value = savedId;
            document.getElementById('saved-player-id').textContent = savedId;
        }
        // Load orders and calculate spending
        this.loadOrders(userId);
    },
    async loadOrders(userId) {
        try {
            const response = await databases.listDocuments(CONFIG.DATABASE_ID, CONFIG.ORDERS_COLLECTION, [
                Appwrite.Query.equal('userId', userId),
                Appwrite.Query.orderDesc('$createdAt')
            ]);
            renderOrders(response.documents);
            const total = response.documents.reduce((sum, o) => sum + (o.total || 0), 0);
            document.getElementById('total-spending').textContent = total.toLocaleString() + ' LKR';
        } catch (e) {
            console.log('No orders yet or DB not configured');
            renderOrders([]);
        }
    }
};

// ============================================
// ORDER MANAGEMENT
// ============================================
function renderOrders(orders) {
    const tbody = document.getElementById('orders-tbody');
    if (!orders || orders.length === 0) {
        tbody.innerHTML = `<tr class="empty-row"><td colspan="8"><i class="fas fa-inbox"></i> No orders yet</td></tr>`;
        return;
    }

    tbody.innerHTML = orders.map((o, idx) => `
        <tr>
            <td><strong>#${o.$id?.slice(-6) || idx + 1}</strong></td>
            <td>${o.playerId || 'N/A'}</td>
            <td>${o.packageName || 'N/A'}</td>
            <td>${o.quantity || 1}</td>
            <td class="neon-text-pink">${(o.total || 0).toLocaleString()} LKR</td>
            <td>${o.paymentMethod || 'N/A'}</td>
            <td><span class="status-badge ${o.status || 'submitted'}">${o.status || 'Submitted'}</span></td>
            <td>${new Date(o.$createdAt).toLocaleString()}</td>
        </tr>
    `).join('');
}

// ============================================
// PAYMENT & RECEIPT
// ============================================
const Payment = {
    showSummary() {
        const container = document.getElementById('order-summary-items');
        const totalEl = document.getElementById('summary-total');

        if (Cart.items.length === 0) {
            container.innerHTML = '<p style="text-align:center;color:var(--text-secondary);padding:20px;">No items in cart</p>';
            totalEl.textContent = '0 LKR';
            return;
        }

        container.innerHTML = Cart.items.map(item => `
            <div class="summary-item">
                <span>${item.name} x${item.qty}</span>
                <span class="neon-text-blue">${(item.price * item.qty).toLocaleString()} LKR</span>
            </div>
        `).join('');
        totalEl.textContent = Cart.getTotal().toLocaleString() + ' LKR';
    },
    async submitReceipt(formData) {
        try {
            // Upload receipt image
            let fileId = null;
            let fileUrl = null;

            if (formData.file) {
                const uploaded = await storage.createFile(CONFIG.BUCKET_ID, 'unique()', formData.file);
                fileId = uploaded.$id;
                fileUrl = `${CONFIG.APPWRITE_ENDPOINT}/storage/buckets/${CONFIG.BUCKET_ID}/files/${fileId}/view?project=${CONFIG.APPWRITE_PROJECT}`;
            }

            // Prepare order data
            const packages = Cart.items.map(i => `${i.name} x${i.qty}`).join(', ');
            const orderData = {
                userId: currentUser ? currentUser.$id : 'guest',
                customerName: currentUser ? currentUser.name : 'Guest',
                email: currentUser ? currentUser.email : 'N/A',
                phone: currentUser ? (currentUser.phone || currentUser.prefs?.phone || 'N/A') : 'N/A',
                playerId: localStorage.getItem('levi_player_id_' + (currentUser?.$id || 'guest')) || 'N/A',
                packageName: packages,
                quantity: Cart.items.reduce((s, i) => s + i.qty, 0),
                total: Cart.getTotal(),
                paymentMethod: 'Bank Transfer / Ez Cash',
                receiptDate: formData.date,
                receiptTime: formData.time,
                receiptBranch: formData.branch,
                receiptRef: formData.ref,
                receiptFileId: fileId,
                receiptUrl: fileUrl,
                status: 'submitted',
                createdAt: new Date().toISOString()
            };

            // Save to database
            const order = await databases.createDocument(
                CONFIG.DATABASE_ID,
                CONFIG.ORDERS_COLLECTION,
                'unique()',
                orderData
            );

            // Send WhatsApp message
            this.sendWhatsApp(orderData, order.$id);

            // Send email (mailto fallback - Appwrite Functions recommended for server-side email)
            this.sendEmail(orderData, order.$id);

            // Clear cart
            Cart.clear();

            AudioSys.success();
            showToast('Order submitted successfully!', 'success');

            // Refresh orders if logged in
            if (currentUser) Auth.loadOrders(currentUser.$id);

            return order;
        } catch (e) {
            AudioSys.error();
            showToast(e.message || 'Order submission failed', 'error');
            throw e;
        }
    },
    sendWhatsApp(data, orderId) {
        const message = `*NEW ORDER - LEVI TOPUP STORE*%0A%0A` +
            `*Order ID:* #${orderId.slice(-6)}%0A` +
            `*Customer:* ${data.customerName}%0A` +
            `*Email:* ${data.email}%0A` +
            `*Phone:* ${data.phone}%0A` +
            `*Player ID:* ${data.playerId}%0A` +
            `*Packages:* ${data.packageName}%0A` +
            `*Total:* ${data.total.toLocaleString()} LKR%0A` +
            `*Payment Ref:* ${data.receiptRef}%0A` +
            `*Date:* ${data.receiptDate} ${data.receiptTime}%0A%0A` +
            `_Please verify payment and process order._`;

        window.open(`https://wa.me/${CONFIG.ADMIN_WHATSAPP}?text=${message}`, '_blank');
    },
    sendEmail(data, orderId) {
        const subject = `New Order #${orderId.slice(-6)} - Levi Topup Store`;
        const body = `Order Details:%0A%0A` +
            `Order ID: ${orderId}%0A` +
            `Customer: ${data.customerName}%0A` +
            `Email: ${data.email}%0A` +
            `Phone: ${data.phone}%0A` +
            `Player ID: ${data.playerId}%0A` +
            `Packages: ${data.packageName}%0A` +
            `Total: ${data.total.toLocaleString()} LKR%0A` +
            `Payment Ref: ${data.receiptRef}%0A` +
            `Receipt Date: ${data.receiptDate} ${data.receiptTime}`;

        window.open(`mailto:${CONFIG.ADMIN_EMAIL}?subject=${subject}&body=${body}`);
    }
};

// ============================================
// MAIN APP CONTROLLER
// ============================================
const app = {
    init() {
        initAppwrite();
        renderProducts();
        Cart.load();
        this.setupEventListeners();
        this.setupAnimations();
        Auth.checkSession();

        // Hide loading screen
        setTimeout(() => {
            document.getElementById('loading-screen').classList.add('hidden');
        }, 2000);

        // Set default date/time in receipt form
        const now = new Date();
        document.getElementById('receipt-date').value = now.toISOString().split('T')[0];
        document.getElementById('receipt-time').value = now.toTimeString().slice(0, 5);
    },

    setupEventListeners() {
        // Cart toggle
        document.getElementById('cart-toggle').addEventListener('click', () => {
            AudioSys.click();
            document.getElementById('cart-sidebar').classList.add('open');
            document.getElementById('cart-overlay').classList.add('active');
        });
        document.getElementById('close-cart').addEventListener('click', () => {
            document.getElementById('cart-sidebar').classList.remove('open');
            document.getElementById('cart-overlay').classList.remove('active');
        });
        document.getElementById('cart-overlay').addEventListener('click', () => {
            document.getElementById('cart-sidebar').classList.remove('open');
            document.getElementById('cart-overlay').classList.remove('active');
        });

        // Mobile menu
        document.getElementById('mobile-toggle').addEventListener('click', () => {
            AudioSys.click();
            document.getElementById('nav-links').classList.toggle('active');
        });

        // Auth tabs
        document.querySelectorAll('.auth-tab').forEach(tab => {
            tab.addEventListener('click', (e) => {
                AudioSys.click();
                document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
                e.target.classList.add('active');
                const tabName = e.target.dataset.tab;
                document.getElementById('login-form').style.display = tabName === 'login' ? 'block' : 'none';
                document.getElementById('register-form').style.display = tabName === 'register' ? 'block' : 'none';
                document.getElementById('phone-form').style.display = 'none';
            });
        });

        // Login form
        document.getElementById('login-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('login-email').value;
            const password = document.getElementById('login-password').value;
            await Auth.login(email, password);
        });

        // Register form
        document.getElementById('register-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const name = document.getElementById('reg-name').value;
            const email = document.getElementById('reg-email').value;
            const phone = document.getElementById('reg-phone').value;
            const password = document.getElementById('reg-password').value;
            await Auth.register(name, email, password, phone);
        });

        // Receipt form
        document.getElementById('receipt-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const formData = {
                date: document.getElementById('receipt-date').value,
                time: document.getElementById('receipt-time').value,
                branch: document.getElementById('receipt-branch').value,
                ref: document.getElementById('receipt-ref').value,
                file: document.getElementById('receipt-file').files[0]
            };
            await Payment.submitReceipt(formData);
            this.closeReceiptModal();
        });

        // File dropzone
        const dropzone = document.getElementById('dropzone');
        const fileInput = document.getElementById('receipt-file');

        dropzone.addEventListener('click', () => fileInput.click());
        dropzone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropzone.classList.add('dragover');
        });
        dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
        dropzone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropzone.classList.remove('dragover');
            if (e.dataTransfer.files.length) {
                fileInput.files = e.dataTransfer.files;
                document.getElementById('file-name').textContent = e.dataTransfer.files[0].name;
            }
        });
        fileInput.addEventListener('change', (e) => {
            if (e.target.files.length) {
                document.getElementById('file-name').textContent = e.target.files[0].name;
            }
        });

        // Sound effects on buttons
        document.querySelectorAll('button, .nav-link, .package-card').forEach(el => {
            el.addEventListener('mouseenter', () => AudioSys.hover());
            el.addEventListener('click', () => AudioSys.click());
        });

        // Smooth scroll for nav links
        document.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', (e) => {
                const href = link.getAttribute('href');
                if (href.startsWith('#')) {
                    e.preventDefault();
                    const target = document.querySelector(href);
                    if (target) {
                        target.scrollIntoView({ behavior: 'smooth' });
                        document.getElementById('nav-links').classList.remove('active');
                    }
                }
            });
        });

        // Scroll animation for navbar
        window.addEventListener('scroll', () => {
            const nav = document.getElementById('navbar');
            if (window.scrollY > 50) {
                nav.style.background = 'rgba(10,10,15,0.95)';
                nav.style.boxShadow = '0 5px 30px rgba(0,0,0,0.3)';
            } else {
                nav.style.background = 'rgba(10,10,15,0.8)';
                nav.style.boxShadow = 'none';
            }
        });
    },

    setupAnimations() {
        // Intersection Observer for scroll animations
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.style.opacity = '1';
                    entry.target.style.transform = 'translateY(0)';
                }
            });
        }, { threshold: 0.1 });

        document.querySelectorAll('.package-card, .stat-card, .contact-card, .bank-card').forEach(el => {
            el.style.opacity = '0';
            el.style.transform = 'translateY(30px)';
            el.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
            observer.observe(el);
        });

        // Animate stat numbers
        const statObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const target = entry.target.querySelector('.stat-number');
                    if (target && target.dataset.target) {
                        this.animateNumber(target, parseInt(target.dataset.target));
                    }
                }
            });
        }, { threshold: 0.5 });

        document.querySelectorAll('.stat-card').forEach(el => statObserver.observe(el));
    },

    animateNumber(element, target) {
        let current = 0;
        const increment = target / 50;
        const timer = setInterval(() => {
            current += increment;
            if (current >= target) {
                element.textContent = target.toLocaleString() + '+';
                clearInterval(timer);
            } else {
                element.textContent = Math.floor(current).toLocaleString();
            }
        }, 30);
    },

    openAuthModal() {
        AudioSys.click();
        document.getElementById('auth-modal').classList.add('active');
        document.body.style.overflow = 'hidden';
    },

    closeAuthModal() {
        document.getElementById('auth-modal').classList.remove('active');
        document.body.style.overflow = '';
    },

    showPhoneLogin() {
        AudioSys.click();
        document.getElementById('login-form').style.display = 'none';
        document.getElementById('register-form').style.display = 'none';
        document.getElementById('phone-form').style.display = 'block';
    },

    showLoginForm() {
        AudioSys.click();
        document.getElementById('phone-form').style.display = 'none';
        document.getElementById('login-form').style.display = 'block';
        document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
        document.querySelector('[data-tab="login"]').classList.add('active');
    },

    sendPhoneOTP() {
        const phone = document.getElementById('phone-number').value;
        if (!phone) { showToast('Please enter phone number', 'warning'); return; }
        Auth.sendPhoneOTP(phone);
    },

    verifyPhoneOTP() {
        const otp = document.getElementById('phone-otp').value;
        if (!otp) { showToast('Please enter OTP', 'warning'); return; }
        Auth.verifyPhoneOTP(otp);
    },

    logout() {
        Auth.logout();
    },

    goToPayment() {
        if (Cart.items.length === 0) {
            showToast('Your cart is empty!', 'warning');
            return;
        }
        AudioSys.click();
        document.getElementById('shop').style.display = 'none';
        document.getElementById('payment').style.display = 'block';
        document.getElementById('payment').scrollIntoView({ behavior: 'smooth' });
        Payment.showSummary();
    },

    backToShop() {
        AudioSys.click();
        document.getElementById('payment').style.display = 'none';
        document.getElementById('shop').style.display = 'block';
        document.getElementById('shop').scrollIntoView({ behavior: 'smooth' });
    },

    showReceiptForm() {
        if (Cart.items.length === 0) {
            showToast('Your cart is empty!', 'warning');
            return;
        }
        AudioSys.click();
        document.getElementById('receipt-modal').classList.add('active');
        document.body.style.overflow = 'hidden';
    },

    closeReceiptModal() {
        document.getElementById('receipt-modal').classList.remove('active');
        document.body.style.overflow = '';
    },

    savePlayerId() {
        const id = document.getElementById('player-id').value.trim();
        if (!id) { showToast('Please enter a Player ID', 'warning'); return; }
        const key = 'levi_player_id_' + (currentUser?.$id || 'guest');
        localStorage.setItem(key, id);
        document.getElementById('saved-player-id').textContent = id;
        AudioSys.success();
        showToast('Player ID saved!', 'success');
    },

    copyToClipboard(text) {
        navigator.clipboard.writeText(text).then(() => {
            AudioSys.success();
            showToast('Copied to clipboard!', 'success');
        }).catch(() => {
            // Fallback
            const ta = document.createElement('textarea');
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            showToast('Copied to clipboard!', 'success');
        });
    },

    async updateAvatar(input) {
        if (!input.files.length || !currentUser) return;
        try {
            const file = input.files[0];
            const uploaded = await storage.createFile(CONFIG.BUCKET_ID, 'unique()', file);
            const url = `${CONFIG.APPWRITE_ENDPOINT}/storage/buckets/${CONFIG.BUCKET_ID}/files/${uploaded.$id}/view?project=${CONFIG.APPWRITE_PROJECT}`;
            await account.updatePrefs({ ...currentUser.prefs, avatar: url });
            document.getElementById('user-avatar').src = url;
            document.getElementById('dash-avatar').src = url;
            AudioSys.success();
            showToast('Avatar updated!', 'success');
        } catch (e) {
            showToast('Failed to upload avatar', 'error');
        }
    },

    showPrivacyPolicy() {
        alert('Privacy Policy\n\n1. We collect only necessary data for order processing.\n2. Your payment receipts are stored securely in Appwrite Storage.\n3. We do not share your personal information with third parties.\n4. You can request data deletion by contacting us.');
    },

    showTerms() {
        alert('Terms & Conditions\n\n1. All sales are final after receipt verification.\n2. Top-up delivery time: 5-30 minutes during operational hours.\n3. Please ensure correct Player ID entry.\n4. We are not affiliated with BloodStrike/NetEase officially.');
    }
};

// ============================================
// INITIALIZE ON DOM READY
// ============================================
document.addEventListener('DOMContentLoaded', () => {
    app.init();
});

// Expose for inline handlers
window.app = app;
window.Cart = Cart;
