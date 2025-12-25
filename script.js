// =========== СИСТЕМА СОХРАНЕНИЯ ЗАКАЗОВ ===========
class OrderManager {
    constructor() {
        this.currentUser = JSON.parse(localStorage.getItem('furgon_currentUser')) || null;
        this.orders = JSON.parse(localStorage.getItem('furgon_orders')) || {};
        if (!this.orders[this.currentUser?.id]) {
            this.orders[this.currentUser?.id] = [];
        }
    }
    
    saveOrder(orderData) {
        if (!this.currentUser) {
            showNotification('Для сохранения заказа необходимо войти в систему', 'error');
            return null;
        }
        
        const order = {
            id: Date.now().toString(),
            userId: this.currentUser.id,
            date: new Date().toISOString(),
            name: orderData.name || `Заказ от ${new Date().toLocaleDateString()}`,
            ...orderData
        };
        
        this.orders[this.currentUser.id].push(order);
        this.saveToStorage();
        
        showNotification('Заказ успешно сохранен!', 'success');
        return order;
    }
    
    getOrders() {
        if (!this.currentUser) return [];
        return this.orders[this.currentUser.id] || [];
    }
    
    deleteOrder(orderId) {
        if (!this.currentUser) return false;
        
        const userOrders = this.orders[this.currentUser.id];
        const index = userOrders.findIndex(o => o.id === orderId);
        
        if (index !== -1) {
            userOrders.splice(index, 1);
            this.saveToStorage();
            return true;
        }
        return false;
    }
    
    loadOrder(orderId) {
        if (!this.currentUser) return null;
        
        const order = this.orders[this.currentUser.id]?.find(o => o.id === orderId);
        if (order) {
            this.applyOrder(order);
            return order;
        }
        return null;
    }
    
    applyOrder(order) {
        // Сброс текущих данных
        resetVisualCalculator();
        
        // Загрузка типа фургона
        if (order.vanType) {
            selectVan(order.vanType);
        }
        
        // Загрузка грузов
        if (order.cargoList && order.cargoList.length > 0) {
            // Очищаем текущий список
            visualCargoList = [];
            cargoCounter = 1;
            
            // Восстанавливаем позиции
            if (selectedVanType) {
                const van = vanData[selectedVanType];
                initCargoPositions(van);
            }
            
            // Добавляем каждый груз
            order.cargoList.forEach(cargoData => {
                const cargoId = Date.now() + Math.random();
                const cargo = {
                    id: cargoId,
                    ...cargoData
                };
                
                // Восстанавливаем позицию
                if (cargo.physicalPos) {
                    const { layer, row, col, rowsNeeded, colsNeeded } = cargo.physicalPos;
                    
                    // Занимаем позиции
                    for (let r = row; r < row + rowsNeeded; r++) {
                        for (let c = col; c < col + colsNeeded; c++) {
                            cargoPositions[layer][r][c] = cargoId;
                        }
                    }
                    
                    // Восстанавливаем визуальную позицию
                    if (selectedVanType) {
                        const van = vanData[selectedVanType];
                        const gridRows = Math.ceil(van.length / cellSize);
                        const gridCols = Math.ceil(van.width / cellSize);
                        
                        const cellWidth = 100 / gridCols;
                        const cellHeight = 100 / gridRows;
                        
                        cargo.position = {
                            layer: layer,
                            left: col * cellWidth,
                            top: (gridRows - row - rowsNeeded) * cellHeight,
                            width: colsNeeded * cellWidth,
                            height: rowsNeeded * cellHeight,
                            zIndex: layer * 10,
                            orientation: cargo.orientation || 'horizontal'
                        };
                    }
                }
                
                visualCargoList.push(cargo);
                cargoCounter++;
            });
            
            updateCargoList();
            updateStats();
            updateVanVisualization();
            updateFrontView();
            
            showNotification(`Загружен заказ "${order.name}"`, 'success');
        }
    }
    
    saveCurrentOrder() {
        if (!this.currentUser) {
            showNotification('Для сохранения заказа необходимо войти в систему', 'error');
            return null;
        }
        
        if (!selectedVanType) {
            showNotification('Сначала выберите фургон', 'error');
            return null;
        }
        
        // Создаем имя для заказа
        const orderName = prompt('Введите название заказа:', 
            `Заказ ${this.getOrders().length + 1} от ${new Date().toLocaleDateString()}`);
        
        if (!orderName) return null;
        
        // Сохраняем текущее состояние
        const orderData = {
            name: orderName,
            vanType: selectedVanType,
            vanData: vanData[selectedVanType],
            cargoList: visualCargoList.map(cargo => ({
                ...cargo,
                id: undefined // Удаляем временный ID
            })),
            stats: {
                totalCargoCount: visualCargoList.length,
                totalVolume: visualCargoList.reduce((sum, cargo) => sum + cargo.volume, 0),
                totalWeight: visualCargoList.reduce((sum, cargo) => sum + cargo.weight, 0),
                efficiency: calculateEfficiency()
            },
            date: new Date().toISOString()
        };
        
        return this.saveOrder(orderData);
    }
    
    saveToStorage() {
        localStorage.setItem('furgon_orders', JSON.stringify(this.orders));
    }
}

// Создаем менеджер заказов
const orderManager = new OrderManager();

// Функция для расчета эффективности
function calculateEfficiency() {
    if (!selectedVanType) return 0;
    
    const van = vanData[selectedVanType];
    const vanVolume = (van.length * van.width * van.height) / 1000000;
    const totalVolume = visualCargoList.reduce((sum, cargo) => sum + cargo.volume, 0);
    
    return Math.min(100, (totalVolume / vanVolume) * 100);
}

// МОДАЛЬНОЕ ОКНО ДЛЯ МОИХ ЗАКАЗОВ
function createOrdersModal() {
    const modalHTML = `
        <div id="orders-modal" class="modal">
            <div class="modal-content" style="max-width: 700px;">
                <div class="modal-header">
                    <h2>Мои заказы</h2>
                    <span class="close-modal">&times;</span>
                </div>
                <div class="modal-body">
                    <div id="orders-list-container" style="margin-bottom: 20px;">
                        <div id="orders-empty" style="text-align: center; padding: 40px 20px; color: #666;">
                            <i class="fas fa-box-open" style="font-size: 48px; margin-bottom: 15px;"></i>
                            <p>У вас пока нет сохраненных заказов</p>
                            <p style="font-size: 14px; margin-top: 10px;">Создайте заказ в калькуляторе и сохраните его</p>
                        </div>
                        <div id="orders-list" style="display: none;"></div>
                    </div>
                    <div style="text-align: center; margin-top: 20px;">
                        <button onclick="orderManager.saveCurrentOrder() && updateOrdersList()" 
                                class="btn-primary" style="width: 100%;">
                            <i class="fas fa-save"></i> Сохранить текущий заказ
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    
    // Закрытие модального окна
    const modal = document.getElementById('orders-modal');
    const closeBtn = modal.querySelector('.close-modal');
    
    closeBtn.addEventListener('click', () => {
        modal.classList.remove('open');
    });
    
    window.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.classList.remove('open');
        }
    });
}

// ОБНОВЛЕНИЕ СПИСКА ЗАКАЗОВ
function updateOrdersList() {
    const orders = orderManager.getOrders();
    const container = document.getElementById('orders-list');
    const empty = document.getElementById('orders-empty');
    
    if (orders.length === 0) {
        container.style.display = 'none';
        empty.style.display = 'block';
        return;
    }
    
    empty.style.display = 'none';
    container.style.display = 'block';
    
    // Сортируем по дате (новые сверху)
    orders.sort((a, b) => new Date(b.date) - new Date(a.date));
    
    let html = '';
    orders.forEach(order => {
        const date = new Date(order.date).toLocaleDateString('ru-RU', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
        
        const vanName = order.vanData?.name || vanData[order.vanType]?.name || 'Неизвестно';
        const cargoCount = order.cargoList?.length || 0;
        const efficiency = order.stats?.efficiency?.toFixed(1) || '0';
        
        html += `
            <div class="order-item" style="border: 1px solid #ddd; border-radius: 8px; padding: 15px; margin-bottom: 10px; background: white;">
                <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                    <div>
                        <h3 style="margin: 0 0 5px 0; color: #333;">${order.name}</h3>
                        <div style="font-size: 14px; color: #666; margin-bottom: 10px;">
                            <span><i class="fas fa-calendar"></i> ${date}</span> • 
                            <span><i class="fas fa-truck"></i> ${vanName}</span> • 
                            <span><i class="fas fa-box"></i> ${cargoCount} грузов</span> • 
                            <span><i class="fas fa-chart-line"></i> ${efficiency}%</span>
                        </div>
                    </div>
                    <div style="display: flex; gap: 5px;">
                        <button onclick="loadOrder('${order.id}')" class="btn-small btn-success" title="Загрузить">
                            <i class="fas fa-download"></i>
                        </button>
                        <button onclick="deleteOrder('${order.id}')" class="btn-small btn-danger" title="Удалить">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
                <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #eee;">
                    <span style="font-size: 14px; color: #555;">
                        Объем: ${order.stats?.totalVolume?.toFixed(2) || '0'} м³ • 
                        Вес: ${order.stats?.totalWeight?.toFixed(1) || '0'} кг
                    </span>
                </div>
            </div>
        `;
    });
    
    container.innerHTML = html;
}

// ФУНКЦИИ ДЛЯ РАБОТЫ С ЗАКАЗАМИ
function loadOrder(orderId) {
    const order = orderManager.loadOrder(orderId);
    if (order) {
        document.getElementById('orders-modal').classList.remove('open');
    }
}

function deleteOrder(orderId) {
    if (confirm('Вы уверены, что хотите удалить этот заказ?')) {
        if (orderManager.deleteOrder(orderId)) {
            showNotification('Заказ удален', 'warning');
            updateOrdersList();
        }
    }
}

function openOrdersModal() {
    if (!orderManager.currentUser) {
        showNotification('Для просмотра заказов необходимо войти в систему', 'error');
        document.getElementById('auth-modal').classList.add('open');
        return;
    }
    
    updateOrdersList();
    document.getElementById('orders-modal').classList.add('open');
}

// КНОПКА "МОИ ЗАКАЗЫ" В ИНТЕРФЕЙСЕ
function addOrdersButton() {
    const visualCalcContainer = document.querySelector('.visual-calculator');
    if (!visualCalcContainer) return;
    
    // Проверяем, есть ли уже кнопка
    if (document.getElementById('my-orders-btn')) return;
    
    const ordersBtn = document.createElement('button');
    ordersBtn.id = 'my-orders-btn';
    ordersBtn.className = 'btn-primary';
    ordersBtn.style.marginLeft = '10px';
    ordersBtn.innerHTML = '<i class="fas fa-box"></i> Мои заказы';
    ordersBtn.onclick = openOrdersModal;
    
    // Ищем контейнер для кнопок
    const buttonsContainer = visualCalcContainer.querySelector('.control-buttons');
    if (buttonsContainer) {
        buttonsContainer.appendChild(ordersBtn);
    } else {
        // Если контейнера нет, создаем его
        const newContainer = document.createElement('div');
        newContainer.className = 'control-buttons';
        newContainer.style.display = 'flex';
        newContainer.style.gap = '10px';
        newContainer.style.marginTop = '20px';
        
        // Добавляем существующие кнопки
        const existingBtns = visualCalcContainer.querySelectorAll('button:not(#my-orders-btn)');
        existingBtns.forEach(btn => newContainer.appendChild(btn));
        
        // Добавляем нашу кнопку
        newContainer.appendChild(ordersBtn);
        
        // Вставляем контейнер
        visualCalcContainer.appendChild(newContainer);
    }
}

// ДОБАВЛЯЕМ CSS СТИЛИ ДЛЯ ЗАКАЗОВ
const ordersStyles = `
<style>

#my-orders-btn {
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    border: none;
    color: white;
}

#my-orders-btn:hover {
    background: linear-gradient(135deg, #5a6fd8 0%, #6a4190 100%);
    transform: translateY(-2px);
    box-shadow: 0 5px 15px rgba(102, 126, 234, 0.3);
}

.order-item {
    transition: all 0.3s ease;
}

.order-item:hover {
    transform: translateY(-2px);
    box-shadow: 0 5px 15px rgba(0,0,0,0.1);
    border-color: #667eea;
}

.btn-success {
    background: #28a745;
    color: white;
    border: none;
}

.btn-success:hover {
    background: #218838;
}

.btn-danger {
    background: #dc3545;
    color: white;
    border: none;
}

.btn-danger:hover {
    background: #c82333;
}

.btn-small {
    padding: 5px 10px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 12px;
}
</style>
`;

// ИНИЦИАЛИЗАЦИЯ СИСТЕМЫ ЗАКАЗОВ
document.addEventListener('DOMContentLoaded', function() {
    // Создаем модальное окно заказов
    createOrdersModal();
    
    // Добавляем кнопку в интерфейс
    setTimeout(addOrdersButton, 500);
    
    // Добавляем стили
    document.head.insertAdjacentHTML('beforeend', ordersStyles);
    
    // Обновляем менеджер заказов при смене пользователя
    const originalLogout = userManager.logout;
    userManager.logout = function() {
        originalLogout.call(this);
        orderManager.currentUser = null;
    };
    
    // Обновляем currentUser в orderManager при входе
    const originalLogin = userManager.login;
    userManager.login = function(login, password) {
        const result = originalLogin.call(this, login, password);
        if (result.success) {
            orderManager.currentUser = result.user;
        }
        return result;
    };
});
// ФУНКЦИЯ ДЛЯ ДОБАВЛЕНИЯ КНОПОК ПРОВЕРКИ РИСКА
function addRiskCheckButtons() {
    // Ждем пока появится контейнер для кнопок
    const checkContainer = () => {
        const actionButtons = document.querySelector('.action-buttons');
        if (!actionButtons) {
            console.log('Контейнер action-buttons еще не загружен, ждем...');
            setTimeout(checkContainer, 500);
            return;
        }
        
        // Проверяем, есть ли уже кнопки
        if (document.getElementById('check-risk-btn')) {
            console.log('Кнопки уже добавлены');
            return;
        }
        
        console.log('Добавляем кнопки проверки риска');
        
        // Создаем кнопку "Проверить риск повреждения"
        const riskButton = document.createElement('button');
        riskButton.id = 'check-risk-btn';
        riskButton.className = 'btn';
        riskButton.style.background = 'linear-gradient(45deg, #FF6B6B, #FF8E53)';
        riskButton.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Проверить риск повреждения';
        riskButton.onclick = checkDamageRisk;
        
        // Создаем кнопку "Показать расстояния"
        const distanceButton = document.createElement('button');
        distanceButton.id = 'show-distance-btn';
        distanceButton.className = 'btn';
        distanceButton.style.background = 'linear-gradient(45deg, #2196F3, #21CBF3)';
        distanceButton.innerHTML = '<i class="fas fa-ruler"></i> Показать расстояния';
        distanceButton.onclick = showEdgeDistanceVisualization;
        
        // Находим кнопку "Проверить устойчивость"
        const stabilityBtn = actionButtons.querySelector('[onclick*="checkStability"]');
        
        if (stabilityBtn) {
            // Вставляем перед кнопкой проверки устойчивости
            actionButtons.insertBefore(distanceButton, stabilityBtn);
            actionButtons.insertBefore(riskButton, stabilityBtn);
        } else {
            // Иначе добавляем в конец
            actionButtons.appendChild(riskButton);
            actionButtons.appendChild(distanceButton);
        }
        
        console.log('Кнопки проверки риска успешно добавлены');
    };
    
    // Запускаем проверку
    setTimeout(checkContainer, 1000);
}

// ОБНОВЛЯЕМ ИНИЦИАЛИЗАЦИЮ - ДОБАВЛЯЕМ КНОПКИ ПРИ ОТКРЫТИИ МОДАЛЬНОГО ОКНА
document.addEventListener('DOMContentLoaded', function() {
  const openBtn = document.getElementById('open-visual-calc-btn');
  const modal = document.getElementById('visual-calc-modal');
  
  if (openBtn && modal) {
    openBtn.addEventListener('click', function(e) {
      e.preventDefault();
      modal.classList.add('open');
      resetVisualCalculator();
      
      // ДОБАВЛЯЕМ КНОПКИ ПОСЛЕ ОТКРЫТИЯ МОДАЛЬНОГО ОКНА
      setTimeout(addRiskCheckButtons, 500);
    });
  }
  
  // ... остальной код инициализации
});

// ОСНОВНАЯ ФУНКЦИЯ КАЛЬКУЛЯТОРА (ваш код продолжается...)
function calculateLoading() {
  const vanType = document.getElementById("van-type").value;
  const cargoType = document.getElementById("cargo-type").value;
  const cargoVolume = parseInt(document.getElementById("cargo-volume").value);

  let vanCapacity = 0;
  let efficiency = 0;

  switch (vanType) {
    case "small": vanCapacity = 10; break;
    case "medium": vanCapacity = 20; break;
    case "large": vanCapacity = 30; break;
    case "xl": vanCapacity = 40; break;
  }

  switch (cargoType) {
    case "standard": efficiency = 0.85; break;
    case "fragile": efficiency = 0.75; break;
    case "irregular": efficiency = 0.65; break;
    case "long": efficiency = 0.55; break;
  }

  const maxLoad = vanCapacity * efficiency;
  const utilization = (cargoVolume / maxLoad) * 100;

  let resultText = "";
  if (cargoVolume <= maxLoad) {
    resultText = `Ваш груз займет ${utilization.toFixed(1)}% пространства. Оптимальная загрузка!`;
  } else {
    resultText = `Ваш груз превышает доступное пространство на ${(cargoVolume - maxLoad).toFixed(1)} м³. Рекомендуем использовать фургон большего размера.`;
  }
  document.getElementById("calculator-result").textContent = resultText;
}

// АВТОРИЗАЦИЯ И РЕГИСТРАЦИЯ В АККАУНТ 
document.addEventListener('DOMContentLoaded', function() {
    const modal = document.getElementById("auth-modal");
    const openBtn = document.getElementById("open-login-btn");
    const closeBtn = document.querySelector(".close-modal");

    if(openBtn) {
        openBtn.addEventListener("click", function(e) {
          e.preventDefault();
          modal.classList.add("open");
        });
    }

    if(closeBtn) {
        closeBtn.addEventListener("click", function() {
          modal.classList.remove("open");
        });
    }

    window.addEventListener("click", function(e) {
      if (e.target == modal) {
        modal.classList.remove("open");
      }
    });
});

function switchTab(tabName) {
  document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));

  if (tabName === 'login') {
      document.querySelectorAll('.auth-tab')[0].classList.add('active');
      document.getElementById('login-form').classList.add('active');
  } else {
      document.querySelectorAll('.auth-tab')[1].classList.add('active');
      document.getElementById('register-form').classList.add('active');
  }
}

// ЛИЧНЫЙ КАБИНЕТ, ДАТАБАЗА АККАУНТОВ
class UserManager {
    constructor() {
        this.users = JSON.parse(localStorage.getItem('furgon_users')) || [];
        this.currentUser = JSON.parse(localStorage.getItem('furgon_currentUser')) || null;
    }
    
    register(userData) {
        if (this.users.find(user => user.login === userData.login)) {
            return { success: false, message: 'Пользователь с таким логином уже существует' };
        }
        
        if (this.users.find(user => user.email === userData.email)) {
            return { success: false, message: 'Пользователь с таким email уже существует' };
        }
        
        const newUser = {
            id: this.generateId(),
            ...userData,
            registrationDate: new Date().toISOString(),
            loginCount: 0,
            lastLogin: null,
            calcUsage: 0,
            orders: []
        };
        
        this.users.push(newUser);
        this.saveUsers();
        
        return { success: true, user: newUser };
    }
    
    login(login, password) {
        const user = this.users.find(u => 
            (u.login === login || u.email === login) && u.password === password
        );
        
        if (user) {
            user.loginCount++;
            user.lastLogin = new Date().toISOString();
            this.saveUsers();
            
            this.currentUser = user;
            localStorage.setItem('furgon_currentUser', JSON.stringify(user));
            
            return { success: true, user };
        } else {
            return { success: false, message: 'Неверный логин/email или пароль' };
        }
    }
    
    logout() {
        this.currentUser = null;
        localStorage.removeItem('furgon_currentUser');
    }
    
    incrementCalcUsage() {
        if (this.currentUser) {
            this.currentUser.calcUsage = (this.currentUser.calcUsage || 0) + 1;
            const userIndex = this.users.findIndex(u => u.id === this.currentUser.id);
            if (userIndex !== -1) {
                this.users[userIndex] = this.currentUser;
                this.saveUsers();
                localStorage.setItem('furgon_currentUser', JSON.stringify(this.currentUser));
            }
        }
    }
    
    generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    }
    
    saveUsers() {
        localStorage.setItem('furgon_users', JSON.stringify(this.users));
    }
}

const userManager = new UserManager();

function showNotification(message, type) {
    let notification = document.getElementById('notification');
    if (!notification) {
        notification = document.createElement('div');
        notification.id = 'notification';
        notification.className = 'notification';
        document.body.appendChild(notification);
    }
    
    notification.textContent = message;
    notification.className = `notification ${type}`;
    notification.style.display = 'block';
    
    setTimeout(() => {
        notification.style.display = 'none';
    }, 3000);
}

const originalCalculateLoading = calculateLoading;
calculateLoading = function() {
    userManager.incrementCalcUsage();
    originalCalculateLoading();
};


const accountStyles = `
    <style>
        .notification {
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 15px 20px;
            border-radius: 5px;
            color: white;
            font-weight: 500;
            box-shadow: 0 5px 15px rgba(0, 0, 0, 0.2);
            z-index: 10000;
            display: none;
        }
        
        .notification.success {
            background: #28a745;
        }
        
        .notification.error {
            background: #dc3545;
        }
        
        .notification.warning {
            background: #ffc107;
            color: #333;
        }
    </style>
`;
document.head.insertAdjacentHTML('beforeend', accountStyles);

// ВИЗУАЛЬНЫЙ КАЛЬКУЛЯТОР С РАСПРЕДЕЛЕНИЕМ ГРУЗОВ

// Данные о фургонахю. Размеры в мм, переводим в см)
const vanData = {
  small: { 
    name: "Маленький", 
    // Багажник автомобиля 
    length: 150,  // см
    width: 100,   // см
    height: 60,   // см
    color: "#4CAF50",
    maxLayers: 2  // Для багажника - максимум 2 слоя
  },
  medium: { 
    name: "Средний", 
    // Фургон 3631×1860×1927 мм 
    length: 363.1,  // см
    width: 186.0,   // см
    height: 192.7,  // см
    color: "#2196F3",
    maxLayers: 4
  },
  large: { 
    name: "Большой", 
    // Фургон 13.6×2.45×2.7 м 
    length: 1360,  // см
    width: 245,    // см
    height: 270,   // см
    color: "#FF9800",
    maxLayers: 5
  }
};

// Хранилище данных
let visualCargoList = []; // Это список. Когда жмется кнопка добавить, создается объект 
// типа каточки груза и добавляется в этот списочек
let selectedVanType = null;
let selectedShape = 'rectangle';
let cargoPositions = {}; // Для отслеживания занятых позиций
let cargoCounter = 1;
let cellSize = 10; // НАЧАЛЬНЫЙ РАЗМЕР В СМ
let orientationMode = 'horizontal'; // НОВОЕ: Режим ориентации груза: 'horizontal' или 'vertical'

// ОКОШЕЧНО ОУОУ
document.addEventListener('DOMContentLoaded', function() {
  const openBtn = document.getElementById('open-visual-calc-btn');
  const modal = document.getElementById('visual-calc-modal');
  
  if (openBtn && modal) {
    openBtn.addEventListener('click', function(e) {
      e.preventDefault();
      modal.classList.add('open');
      resetVisualCalculator();
    });
  }
  
  window.addEventListener('click', function(e) {
    if (e.target === modal) {
      closeVisualCalc();
    }
  });
  
  // ВЫЗОВ ФУНКЦИИ ИНДИКАТОРА ВЕСА
  updateWeightIndicator();
  
  // ИНИЦИАЛИЗАЦИЯ ПЕРЕКЛЮЧАТЕЛЯ ОРИЕНТАЦИИ
  initOrientationToggle();
});

function closeVisualCalc() {
  document.getElementById('visual-calc-modal').classList.remove('open');
}

// ИНИЦИАЛИЗАЦИЯ ПЕРЕКЛЮЧАТЕЛЯ ОРИЕНТАЦИИ
function initOrientationToggle() {
  const toggleBtns = document.querySelectorAll('.orientation-btn');
  if (toggleBtns.length > 0) {
    toggleBtns.forEach(btn => {
      btn.addEventListener('click', function() {
        const mode = this.getAttribute('data-orientation');
        selectOrientation(mode);
      });
    });
  }
}

// ВЫБОР ОРИЕНТАЦИИ ГРУЗА
function selectOrientation(mode) {
  orientationMode = mode;
  document.querySelectorAll('.orientation-btn').forEach(btn => {
    btn.classList.remove('active');
  });
  document.querySelector(`.orientation-btn[data-orientation="${mode}"]`).classList.add('active');
  
  // Автоматическое обновление размеров при смене ориентации
  autoRotateDimensions();
}

// АВТОМАТИЧЕСКОЕ ПОВОРОТ РАЗМЕРОВ ПРИ СМЕНЕ ОРИЕНТАЦИИ
function autoRotateDimensions() {
  const lengthInput = document.getElementById('cargo-length');
  const widthInput = document.getElementById('cargo-width');
  const heightInput = document.getElementById('cargo-height');
  
  let length = parseFloat(lengthInput.value) || 0;
  let width = parseFloat(widthInput.value) || 0;
  let height = parseFloat(heightInput.value) || 0;
  
  if (length === 0 || width === 0 || height === 0) return;
  
  if (orientationMode === 'vertical') {
    // Для вертикальной ориентации: высота становится длиной или шириной в зависимости от габаритов
    // Находим наибольшее измерение и ставим его как высоту
    const dimensions = [length, width, height];
    dimensions.sort((a, b) => a - b);
    
    // Наименьшее измерение будет шириной, среднее - длиной, наибольшее - высотой
    if (height !== dimensions[2]) {
      // Если высота не наибольшая, меняем местами
      const temp = height;
      height = dimensions[2];
      
      if (length === dimensions[2]) {
        length = temp;
      } else if (width === dimensions[2]) {
        width = temp;
      }
    }
  }
  
  // Обновляем поля ввода
  lengthInput.value = length;
  widthInput.value = width;
  heightInput.value = height;
  
  validateDimensions();
}

// Выбор формы груза
function selectShape(shape) {
  selectedShape = shape;
  document.querySelectorAll('.shape-btn').forEach(btn => {
    btn.classList.remove('active');
  });
  document.querySelector(`.shape-btn[data-shape="${shape}"]`).classList.add('active');
  
  // Автозаполнение размеров для некоторых форм
  if (shape === 'square') {
    document.getElementById('cargo-width').value = document.getElementById('cargo-length').value;
    document.getElementById('cargo-height').value = document.getElementById('cargo-length').value;
  } else if (shape === 'sphere') {
    document.getElementById('cargo-width').value = document.getElementById('cargo-length').value;
    document.getElementById('cargo-height').value = document.getElementById('cargo-length').value;
  } else if (shape === 'cylinder') {
    document.getElementById('cargo-width').value = document.getElementById('cargo-length').value;
  }
  
  validateDimensions();
}

// ВМЕЩАЕТСЯ ЛИ??
function validateDimensions() {
  if (!selectedVanType) return;
  
  const van = vanData[selectedVanType];
  let length = parseFloat(document.getElementById('cargo-length').value) || 0;
  let width = parseFloat(document.getElementById('cargo-width').value) || 0;
  let height = parseFloat(document.getElementById('cargo-height').value) || 0;
  
  // Для вертикальной ориентации проверяем высоту груза
  if (orientationMode === 'vertical') {
    if (height > van.height) {
      showNotification('Высота груза превышает высоту фургона для вертикальной установки!', 'error');
      return false;
    }
  }
  
  // Проверяем, не превышает ли груз размеры фургона
  if (length > van.length || width > van.width || height > van.height) {
    showNotification('Груз превышает размеры фургона по одному из измерений!', 'error');
    return false;
  }
  
  return true;
}

// ОБНОВЛЕНИЕ КОЛИЧЕСТВА ВЕСА
function updateWeightIndicator() {
  const weight = parseFloat(document.getElementById('cargo-weight').value) || 0;
  const indicator = document.getElementById('weight-indicator');
  
  indicator.className = 'weight-indicator';
  if (weight < 10) {
    indicator.classList.add('weight-light');
  } else if (weight < 20) {
    indicator.classList.add('weight-medium');
  } else {
    indicator.classList.add('weight-heavy');
  }
}

// Размер клетки сетки в зависимости от размера фургона
function calculateCellSize(van) {
  const minDimension = Math.min(van.length, van.width);
  // Размер клетки от 5 до 20 см в зависимости от размера фургона
  cellSize = Math.max(5, Math.min(20, Math.floor(minDimension / 20)));
  return cellSize;
}

// Выбор фургона
function selectVan(vanType) {
  selectedVanType = vanType;
  const van = vanData[vanType];
  
  // КАЛЬКУЛЕЙТ Размер клетки
  cellSize = calculateCellSize(van);
  
  // КАЛЬКУЛЕЙТ объем фургона
  const volume = (van.length * van.width * van.height) / 1000000; // м³
  
  document.querySelectorAll('.van-option').forEach(option => {
    option.classList.remove('selected');
  });
  document.querySelector(`.van-option[data-size="${vanType}"]`).classList.add('selected');
  
  document.getElementById('current-van-type').textContent = van.name;
  document.getElementById('current-van-dimensions').textContent = 
    `${(van.length/100).toFixed(1)}×${(van.width/100).toFixed(1)}×${(van.height/100).toFixed(1)} м`;
  document.getElementById('current-van-volume').textContent = volume.toFixed(2) + ' м³';
  document.getElementById('free-volume').textContent = volume.toFixed(2) + ' м³';
  
  // ВЫЗОВ ФУНКЦИИ ПОЗИЦИЙ
  initCargoPositions(van);
  
  // ОБНОВЛЕНИЕ ПРЕДЕЛЬНЫХ В ДАННОМ СЛУЧАЕ ЗНАЧЕНИЙ РАЗМЕРОВ
  document.getElementById('cargo-length').max = van.length;
  document.getElementById('cargo-width').max = van.width;
  document.getElementById('cargo-height').max = van.height;
  
  updateVanVisualization(); // ОБНОВЛЕНИЕ ОТОБРАЖЕНИЯ ГРУЗОВ
  updateStats();
  updateFrontView(); // ОБНОВЛЕНИЕ ВИДА СПЕРЕДИ
}

// ФУНКЦИЯ СТРУТУРИЗАЦИИ ГРУЗОВ
function initCargoPositions(van) {
  cargoPositions = {};
  const gridCols = Math.ceil(van.width / cellSize);
  const gridRows = Math.ceil(van.length / cellSize); // Длина = количество строк
  
  for (let layer = 0; layer < van.maxLayers; layer++) {
    cargoPositions[layer] = {};
    for (let row = 0; row < gridRows; row++) {
      cargoPositions[layer][row] = {};
      for (let col = 0; col < gridCols; col++) {
        cargoPositions[layer][row][col] = null;
      }
    }
  }
}

// Определение категории веса
function getWeightCategory(weight) {
  if (weight < 10) return 'light';
  if (weight < 20) return 'medium';
  return 'heavy';
}

// Цвета по категориям веса
function getWeightColor(category) {
  switch(category) {
    case 'light': return '#4CAF50';
    case 'medium': return '#FF9800';
    case 'heavy': return '#F44336';
    default: return '#9E9E9E';
  }
}

// Проверка возможности размещения груза С УЧЕТОМ ОРИЕНТАЦИИ
function canPlaceCargo(layer, startRow, startCol, rowsNeeded, colsNeeded, isFragile, isIrregular, orientation) {
  if (!selectedVanType) return false;
  
  const van = vanData[selectedVanType];
  const gridRows = Math.ceil(van.length / cellSize);
  const gridCols = Math.ceil(van.width / cellSize);
  
  // Проверка границ
  if (startRow + rowsNeeded > gridRows || startCol + colsNeeded > gridCols) {
    return false;
  }
  
  // Для вертикальной ориентации проверяем высоту слоя
  if (orientation === 'vertical') {
    // Для вертикального груза проверяем, что он помещается по высоте
    // (слой не должен превышать максимальную высоту фургона)
    // В данном случае layer уже учитывает высоту
    if (layer >= van.maxLayers) return false;
  }
  
  // Для нестандартной формы - проверяем только нижний слой
  if (isIrregular && layer > 0) return false;
  
  // ПРОВЕРКА ХРУПКОСТИ ГРУЗА
  // ХРУПКИЙ СВЕРХУ = НАЙС
  if (isFragile) {
    // На хрупкий груз нельзя ставить другие грузы
    // При размещении хрупкого груза мы не можем размещать что-либо сверху него
  }
  
  // Проверка занятости позиций
  for (let r = startRow; r < startRow + rowsNeeded; r++) {
    for (let c = startCol; c < startCol + colsNeeded; c++) {
      if (cargoPositions[layer][r][c] !== null) {
        return false;
      }
    }
  }
  
  // Если это хрупкий груз, проверяем, нет ли под ним другого хрупкого груза
  if (isFragile && layer > 0) {
    for (let r = startRow; r < startRow + rowsNeeded; r++) {
      for (let c = startCol; c < startCol + colsNeeded; c++) {
        // Проверяем позицию под текущей
        const cargoBelow = cargoPositions[layer - 1][r][c];
        if (cargoBelow) {
          const cargoBelowData = visualCargoList.find(c => c.id === cargoBelow);
          if (cargoBelowData && cargoBelowData.fragile) {
            return false; // Нельзя ставить хрупкий груз на хрупкий
          }
        }
      }
    }
  }
  
  return true;
}

// Проверка возможности поставить груз на хрупкий
function canPlaceAboveFragile(layer, startRow, startCol, rowsNeeded, colsNeeded) {
  if (layer === 0) return true; // На нижнем слое нет грузов под ним
  
  for (let r = startRow; r < startRow + rowsNeeded; r++) {
    for (let c = startCol; c < startCol + colsNeeded; c++) {
      const cargoBelow = cargoPositions[layer - 1][r][c];
      if (cargoBelow) {
        const cargoBelowData = visualCargoList.find(c => c.id === cargoBelow);
        if (cargoBelowData && cargoBelowData.fragile) {
          return false; // Нельзя ставить на хрупкий груз
        }
      }
    }
  }
  return true;
}

// Алгоритм размещения грузов С УЧЕТОМ ОРИЕНТАЦИИ
function findPositionForCargo(cargo) {
  if (!selectedVanType) return null;
  
  const van = vanData[selectedVanType];
  const weightCategory = getWeightCategory(cargo.weight);
  const isFragile = cargo.fragile;
  const isIrregular = cargo.shape === 'irregular';
  const orientation = cargo.orientation || 'horizontal';
  
  // Рассчитываем размер в клетках сетки с учетом ориентации
  let rowsNeeded, colsNeeded;
  
  if (orientation === 'vertical') {
    // Для вертикальной ориентации: высота груза определяет "толщину" слоя
    // Длина и ширина - это основание груза
    rowsNeeded = Math.max(1, Math.ceil(cargo.length / cellSize));
    colsNeeded = Math.max(1, Math.ceil(cargo.width / cellSize));
    // Высота обрабатывается отдельно через layer
  } else {
    // Горизонтальная ориентация
    rowsNeeded = Math.max(1, Math.ceil(cargo.length / cellSize));
    colsNeeded = Math.max(1, Math.ceil(cargo.width / cellSize));
  }
  
  // Определяем приоритетные слои в зависимости от веса и ориентации
  let layerOrder = [];
  
  if (orientation === 'vertical') {
    // Вертикальные грузы всегда на нижнем слое
    layerOrder = [0];
  } else {
    switch(weightCategory) {
      case 'heavy':
        // Тяжелые грузы - только нижний слой
        layerOrder = [0];
        break;
      case 'medium':
        // Средние грузы - сначала нижний слой, потом второй
        layerOrder = [0, 1];
        break;
      case 'light':
        // Легкие грузы - можно на любой слой, кроме тех, где под ним хрупкий груз
        layerOrder = Array.from({length: van.maxLayers}, (_, i) => i);
        break;
    }
  }
  
  // Ищем позицию по алгоритму
  for (let layer of layerOrder) {
    // Для тяжелых грузов на нижнем слое начинаем поиск снизу
    if (weightCategory === 'heavy' && layer === 0 && orientation === 'horizontal') {
      const gridRows = Math.ceil(van.length / cellSize);
      for (let row = gridRows - rowsNeeded; row >= 0; row--) {
        for (let col = 0; col <= Math.ceil(van.width / cellSize) - colsNeeded; col++) {
          if (canPlaceCargo(layer, row, col, rowsNeeded, colsNeeded, isFragile, isIrregular, orientation)) {
            if (!isFragile || canPlaceAboveFragile(layer, row, col, rowsNeeded, colsNeeded)) {
              return { layer, row, col, rowsNeeded, colsNeeded, orientation };
            }
          }
        }
      }
    } else {
      // Для остальных - стандартный поиск
      const gridRows = Math.ceil(van.length / cellSize);
      const gridCols = Math.ceil(van.width / cellSize);
      
      for (let row = 0; row <= gridRows - rowsNeeded; row++) {
        for (let col = 0; col <= gridCols - colsNeeded; col++) {
          if (canPlaceCargo(layer, row, col, rowsNeeded, colsNeeded, isFragile, isIrregular, orientation)) {
            // Проверяем, можно ли ставить на хрупкий груз
            if (!isFragile || canPlaceAboveFragile(layer, row, col, rowsNeeded, colsNeeded)) {
              return { layer, row, col, rowsNeeded, colsNeeded, orientation };
            }
          }
        }
      }
    }
  }
  
  return null;
}

// Размещение груза на найденной позиции
function placeCargo(cargo, position) {
  if (!position) return false;
  
  const { layer, row, col, rowsNeeded, colsNeeded, orientation } = position;
  
  // Занимаем позиции
  for (let r = row; r < row + rowsNeeded; r++) {
    for (let c = col; c < col + colsNeeded; c++) {
      cargoPositions[layer][r][c] = cargo.id;
    }
  }
  
  cargo.physicalPos = {
    layer: layer,
    row: row,
    col: col,
    rowsNeeded: rowsNeeded,
    colsNeeded: colsNeeded,
    orientation: orientation
  };
  
  // Рассчитываем визуальные координаты
  const van = vanData[selectedVanType];
  const gridRows = Math.ceil(van.length / cellSize);
  const gridCols = Math.ceil(van.width / cellSize);
  
  const cellWidth = 100 / gridCols;
  const cellHeight = 100 / gridRows;
  
  cargo.position = {
    layer: layer,
    left: col * cellWidth,
    top: (gridRows - row - rowsNeeded) * cellHeight,
    width: colsNeeded * cellWidth,
    height: rowsNeeded * cellHeight,
    zIndex: layer * 10,
    orientation: orientation
  };
  
  return true;
}

// Добавление груза
function addCargo() {
  console.log("Функция addCargo вызвана");
  
  if (!selectedVanType) {
    showNotification('Сначала выберите фургон!', 'error');
    return;
  }
  
  // Получаем данные груза
  const van = vanData[selectedVanType];
  const name = document.getElementById('cargo-name').value || 'Груз';
  let length = parseFloat(document.getElementById('cargo-length').value) || 0;
  let width = parseFloat(document.getElementById('cargo-width').value) || 0;
  let height = parseFloat(document.getElementById('cargo-height').value) || 0;
  const weight = parseFloat(document.getElementById('cargo-weight').value) || 5;
  const fragile = document.getElementById('cargo-fragile').checked;
  const quantity = parseInt(document.getElementById('cargo-quantity').value) || 1;
  
  // Проверяем размеры
  if (length <= 0 || width <= 0 || height <= 0 || weight < 0) {
    showNotification('Проверьте введенные данные!', 'error');
    return;
  }
  
  // Для вертикальной ориентации проверяем высоту
  if (orientationMode === 'vertical') {
    if (height > van.height) {
      showNotification('Высота груза превышает высоту фургона для вертикальной установки!', 'error');
      return;
    }
    // Для вертикальной ориентации можно пересчитать размеры
    // Наибольшая сторона становится высотой
    const dimensions = [length, width, height];
    dimensions.sort((a, b) => b - a); // По убыванию
    height = dimensions[0]; // Наибольшее измерение - высота
  }
  
  // Проверяем, не превышает ли груз размеры фургона
  if (length > van.length || width > van.width || height > van.height) {
    showNotification('Груз превышает размеры фургона! Уменьшите размеры груза.', 'error');
    return;
  }
  
  // Объем в м³
  let volume = 0;
  switch(selectedShape) {
    case 'rectangle':
    case 'square':
    case 'irregular':
      volume = (length * width * height) / 1000000;
      break;
    case 'cylinder':
      const radius = width / 2;
      volume = (Math.PI * radius * radius * height) / 1000000;
      break;
    case 'sphere':
      const radiusSphere = length / 2;
      volume = (4/3 * Math.PI * radiusSphere * radiusSphere * radiusSphere) / 1000000;
      break;
  }
  
  const weightCategory = getWeightCategory(weight);
  const color = getWeightColor(weightCategory);
  
  let placedCount = 0;
  
  for (let i = 0; i < quantity; i++) {
    const cargoId = Date.now() + Math.random();
    
    const cargoData = {
      id: cargoId,
      name: name,
      shape: selectedShape,
      length: length,
      width: width,
      height: height,
      volume: volume,
      weight: weight,
      weightCategory: weightCategory,
      fragile: fragile,
      color: color,
      placedOrder: cargoCounter++,
      orientation: orientationMode // НОВОЕ: сохраняем ориентацию
    };
    
    // Находим позицию
    const position = findPositionForCargo(cargoData);
    
    if (position && placeCargo(cargoData, position)) {
      visualCargoList.push(cargoData);
      placedCount++;
    } else {
      break;
    }
  }
  
  if (placedCount > 0) {
    updateCargoList();
    updateStats();
    updateVanVisualization(); // ОБНОВЛЕНИЕ ОТОБРАЖЕНИЯ ГРУЗОВ
    updateFrontView(); // ОБНОВЛЕНИЕ ВИДА СПЕРЕДИ
    
    if (placedCount < quantity) {
      showNotification(`Добавлено ${placedCount} из ${quantity} груз(ов). Нет места для остальных.`, 'warning');
    } else {
      showNotification(`Добавлено ${placedCount} груз(ов)`, 'success');
    }
  } else {
    showNotification('Нет места для размещения груза!', 'error');
  }
}

// Обновление списка грузов
function updateCargoList() {
  const cargoListElement = document.getElementById('cargo-list');
  const countElement = document.querySelector('.cargo-count');
  
  if (visualCargoList.length === 0) {
    cargoListElement.innerHTML = `
      <div class="empty-list">
        <i class="fas fa-box-open"></i>
        <p>Грузы еще не добавлены</p>
      </div>
    `;
    countElement.textContent = '(0)';
    return;
  }
  
  // Группируем грузы по имени
  const groupedCargo = {};
  visualCargoList.forEach(cargo => {
    if (!groupedCargo[cargo.name]) {
      groupedCargo[cargo.name] = {
        count: 0,
        volume: 0,
        weight: 0,
        color: cargo.color,
        fragile: cargo.fragile,
        weightCategory: cargo.weightCategory,
        orientation: cargo.orientation
      };
    }
    groupedCargo[cargo.name].count++;
    groupedCargo[cargo.name].volume += cargo.volume;
    groupedCargo[cargo.name].weight += cargo.weight;
  });
  
  let html = '';
  Object.keys(groupedCargo).forEach(name => {
    const data = groupedCargo[name];
    const weightColor = getWeightColor(data.weightCategory);
    const orientationIcon = data.orientation === 'vertical' ? '↕' : '↔';
    const orientationTitle = data.orientation === 'vertical' ? ' (Вертикально)' : ' (Горизонтально)';
    
    html += `
      <div class="cargo-item">
        <div class="cargo-color" style="background-color: ${data.color}">
          ${data.fragile ? '<div style="position:absolute;top:2px;right:2px;color:#FFC107;font-size:10px;">⚠</div>' : ''}
          <div class="orientation-icon">${orientationIcon}</div>
        </div>
        <div class="cargo-info">
          <div class="cargo-name">
            ${name}${orientationTitle}
            ${data.fragile ? '<span class="fragile-badge">Хрупкий</span>' : ''}
          </div>
          <div class="cargo-details">
            <span class="weight-badge" style="background-color: ${weightColor}"></span>
            ${data.count} шт. • ${data.volume.toFixed(2)} м³ • ${data.weight.toFixed(1)} кг
          </div>
        </div>
        <div class="cargo-actions">
          <button class="btn-small" onclick="removeCargoByName('${name}')" title="Удалить все">
            <i class="fas fa-trash"></i>
          </button>
        </div>
      </div>
    `;
  });
  
  cargoListElement.innerHTML = html;
  countElement.textContent = `(${visualCargoList.length})`;
}

// Обновление статистики
function updateStats() {
  if (!selectedVanType) return;
  
  const van = vanData[selectedVanType];
  const vanVolume = (van.length * van.width * van.height) / 1000000; // м³
  const totalVolume = visualCargoList.reduce((sum, cargo) => sum + cargo.volume, 0);
  const totalWeight = visualCargoList.reduce((sum, cargo) => sum + cargo.weight, 0);
  const efficiency = Math.min(100, (totalVolume / vanVolume) * 100);
  
  // Считаем статистику по ориентациям
  const verticalCount = visualCargoList.filter(c => c.orientation === 'vertical').length;
  const horizontalCount = visualCargoList.filter(c => c.orientation === 'horizontal').length;
  
  document.getElementById('total-cargo-count').textContent = visualCargoList.length;
  document.getElementById('total-volume').textContent = totalVolume.toFixed(2) + ' м³';
  document.getElementById('loaded-volume').textContent = `${totalVolume.toFixed(2)} м³ (${efficiency.toFixed(1)}%)`;
  document.getElementById('free-volume').textContent = Math.max(0, (vanVolume - totalVolume).toFixed(2)) + ' м³';
  document.getElementById('efficiency').textContent = efficiency.toFixed(1) + '%';
  document.getElementById('total-weight').textContent = totalWeight.toFixed(1) + ' кг';
  
  // Обновляем статистику ориентаций, если элемент существует
  const orientationStats = document.getElementById('orientation-stats');
  if (orientationStats) {
    orientationStats.innerHTML = `
      <div>Вертикальные: ${verticalCount}</div>
      <div>Горизонтальные: ${horizontalCount}</div>
    `;
  }
}

// ОБНОВЛЕНИЕ ОТОБРАЖЕНИЯ ГРУЗОВ (ВИД СВЕРХУ)
// ОБНОВЛЕНИЕ ОТОБРАЖЕНИЯ ГРУЗОВ (ВИД СВЕРХУ) - ТОЛЬКО ГРУЗЫ, БЕЗ ЯЧЕЕК
function updateVanVisualization() {
    const vanView = document.getElementById('van-3d-view');
    
    if (!selectedVanType) {
        vanView.innerHTML = `
            <div class="placeholder-visual">
                <i class="fas fa-truck-moving"></i>
                <p>Выберите фургон и добавьте грузы</p>
            </div>
        `;
        return;
    }
    
    const van = vanData[selectedVanType];
    const vanVolume = (van.length * van.width * van.height) / 1000000;
    const totalVolume = visualCargoList.reduce((sum, cargo) => sum + cargo.volume, 0);
    const fillPercentage = Math.min(100, (totalVolume / vanVolume) * 100);
    
    // Создаем ТОЛЬКО грузы, без сетки и ячеек
    let cargoHtml = '';
    visualCargoList.forEach((cargo, index) => {
        if (cargo.position) {
            const borderStyle = cargo.position.layer > 0 ? '2px solid #333' : '1px solid rgba(0,0,0,0.1)';
            const borderRadius = cargo.shape === 'sphere' ? '50%' : 
                                cargo.shape === 'cylinder' ? '5px' : '3px';
            
            // Рамка для хрупких грузов
            const fragileBorder = cargo.fragile ? '2px dashed #FFC107' : 'none';
            
            // Стиль для вертикальных грузов
            const verticalStyle = cargo.orientation === 'vertical' ? 'background: linear-gradient(90deg, ' + cargo.color + ', ' + cargo.color + ' 70%, rgba(255,255,255,0.3) 100%);' : '';
            
            cargoHtml += `
                <div class="cargo-visual ${cargo.position.layer > 0 ? 'cargo-stacked' : ''} ${cargo.orientation === 'vertical' ? 'cargo-vertical' : 'cargo-horizontal'}" 
                    style="background-color: ${cargo.color}; 
                            left: ${cargo.position.left}%; 
                            top: ${cargo.position.top}%;
                            width: ${cargo.position.width}%; 
                            height: ${cargo.position.height}%;
                            border-radius: ${borderRadius};
                            border: ${borderStyle};
                            outline: ${fragileBorder};
                            z-index: ${cargo.position.zIndex};
                            ${verticalStyle}"
                    title="${cargo.name}
Вес: ${cargo.weight} кг (${cargo.weightCategory})
${cargo.fragile ? 'ХРУПКИЙ - сверху нельзя ставить грузы\n' : ''}Объем: ${cargo.volume.toFixed(2)} м³
Размеры: ${cargo.length}×${cargo.width}×${cargo.height} см
Слой: ${cargo.position.layer + 1}
Ориентация: ${cargo.orientation === 'vertical' ? 'Вертикальная' : 'Горизонтальная'}">
                    <div class="cargo-label">${cargo.placedOrder}</div>
                    ${cargo.fragile ? '<div class="cargo-fragile-icon">⚠</div>' : ''}
                    ${cargo.orientation === 'vertical' ? '<div class="orientation-indicator">↕</div>' : ''}
                </div>
            `;
        }
    });
    
    // СЛОИ (только индикаторы слоев, без сетки)
    let layersHtml = '<div class="cargo-layers">';
    for (let i = 0; i < van.maxLayers; i++) {
        const layerColor = i === 0 ? '#E0E0E0' : 
                          i === 1 ? '#BDBDBD' : 
                          i === 2 ? '#9E9E9E' : 
                          i === 3 ? '#757575' : '#616161';
        layersHtml += `<div class="layer-indicator" style="background-color: ${layerColor}" title="Слой ${i+1}"></div>`;
    }
    layersHtml += '</div>';
    
    // ТОЛЬКО контур фургона и грузы
    vanView.innerHTML = `
        <div class="van-outline" style="border-color: ${van.color}">
            ${cargoHtml}
        </div>
        <div class="van-label">
            <div class="van-name">${van.name}</div>
            <div class="van-fill-text">Заполнено на ${fillPercentage.toFixed(1)}%</div>
            ${layersHtml}
        </div>
    `;
}

function updateFrontView() {
  const frontView = document.getElementById('van-front-view');
  
  if (!frontView) {
    // Создаем элемент для вида спереди, если его нет
    const vanVisualization = document.querySelector('.van-visualization');
    if (vanVisualization) {
      const frontViewSection = document.createElement('div');
      frontViewSection.className = 'front-view-section';
      frontViewSection.innerHTML = `
        <h3>Вид спереди <small>(Ширина × Высота)</small></h3>
        <div id="van-front-view" class="van-3d-view front-view-container">
          <div class="placeholder-visual">
            <i class="fas fa-eye"></i>
            <p>Добавьте грузы для отображения вида спереди</p>
          </div>
        </div>
      `;
      vanVisualization.parentNode.insertBefore(frontViewSection, vanVisualization.nextSibling);
      return;
    }
  }
  
  if (!selectedVanType) {
    frontView.innerHTML = `
      <div class="placeholder-visual">
        <i class="fas fa-eye"></i>
        <p>Выберите фургон и добавьте грузы</p>
      </div>
    `;
    return;
  }
  
  const van = vanData[selectedVanType];
  
  if (visualCargoList.length === 0) {
    frontView.innerHTML = `
      <div class="placeholder-visual">
        <i class="fas fa-boxes"></i>
        <p>Добавьте грузы для отображения вида спереди</p>
      </div>
    `;
    return;
  }
  
  // Создаем сетку для вида спереди (ширина × высота)
  let gridHtml = '<div class="van-grid" style="';
  const gridCols = Math.ceil(van.width / cellSize);
  const gridRows = Math.ceil(van.height / (cellSize * 2));
  
  gridHtml += `grid-template-columns: repeat(${gridCols}, 1fr);`;
  gridHtml += `grid-template-rows: repeat(${gridRows}, 1fr);`;
  gridHtml += '">';
  for (let i = 0; i < gridRows * gridCols; i++) {
    gridHtml += '<div class="grid-cell"></div>';
  }
  gridHtml += '</div>';
  
  // ПРОСТАЯ ШКАЛА ВЫСОТЫ ЗА ГРАНИЦЕЙ ФУРГОНА (СПРАВА)
  let heightScale = '<div class="height-scale-outer">';
  
  // Добавляем маркеры высоты
  for (let i = 0; i <= 4; i++) {
    const height = (i * van.height / 4 / 100).toFixed(1);
    const position = (i * 25);
    heightScale += `
      <div class="height-marker" style="bottom: ${position}%">
        <span>${height} м</span>
      </div>
    `;
  }
  heightScale += '</div>';
  
  // Создаем грузы для вида спереди
  let cargoHtml = '';
  visualCargoList.forEach((cargo) => {
    if (cargo.physicalPos) {
      // Для вида спереди используем ширину (X) и высоту (Z)
      const left = (cargo.physicalPos.col / gridCols) * 100;
      const width = (cargo.physicalPos.colsNeeded / gridCols) * 100;
      
      // Высота груза в процентах от высоты фургона
      let heightPercent, bottom;
      
      if (cargo.orientation === 'vertical') {
        // Для вертикальных грузов используем реальную высоту груза
        heightPercent = (cargo.height / van.height) * 100;
        bottom = 0; // Вертикальные грузы стоят на полу
      } else {
        // Для горизонтальных грузов высота меньше
        heightPercent = (cargo.height / van.height) * 100 * 0.9;
        bottom = (cargo.physicalPos.layer * 20); // Смещение по слоям
      }
      
      // Ограничиваем максимальную высоту
      heightPercent = Math.min(heightPercent, 100 - bottom);
      
      const verticalStyle = cargo.orientation === 'vertical' ? 'background: linear-gradient(180deg, ' + cargo.color + ', ' + cargo.color + ' 70%, rgba(255,255,255,0.3) 100%); border-left: 3px solid rgba(0,0,0,0.3); border-right: 3px solid rgba(0,0,0,0.3);' : '';
      
      cargoHtml += `
        <div class="cargo-front-view ${cargo.orientation === 'vertical' ? 'cargo-vertical' : 'cargo-horizontal'}" 
            style="background-color: ${cargo.color}; 
                    left: ${left}%; 
                    bottom: ${bottom}%;
                    width: ${width}%; 
                    height: ${heightPercent}%;
                    border: ${cargo.fragile ? '2px dashed #FFC107' : '1px solid rgba(0,0,0,0.1)'};
                    z-index: ${cargo.physicalPos.layer};
                    ${verticalStyle}"
            title="${cargo.name}
Вес: ${cargo.weight} кг
Высота: ${cargo.height} см
Ширина: ${cargo.width} см
Слой: ${cargo.physicalPos.layer + 1}
Ориентация: ${cargo.orientation === 'vertical' ? 'Вертикальная' : 'Горизонтальная'}">
          <div class="cargo-label">${cargo.placedOrder}</div>
          ${cargo.fragile ? '<div class="cargo-fragile-icon">⚠</div>' : ''}
          ${cargo.orientation === 'vertical' ? '<div class="orientation-indicator">↕</div>' : ''}
        </div>
      `;
    }
  });
  
  frontView.innerHTML = `
    <div class="van-outline" style="border-color: ${van.color}">
      ${gridHtml}
      ${cargoHtml}
      ${heightScale}
    </div>
  `;
}

// УДАЛЕНИЕ ГРУЗА ПО ИМЕНИ
function removeCargoByName(name) {
  if (!confirm(`Удалить все грузы "${name}"?`)) return;
  
  // Удаляем из списка
  const removedIds = visualCargoList
    .filter(cargo => cargo.name === name)
    .map(cargo => cargo.id);
  
  visualCargoList = visualCargoList.filter(cargo => cargo.name !== name);
  
  // ОСВОБОЖДЕНИЕ ПОЗИЦИЙ 
  removedIds.forEach(id => {
    for (let layer in cargoPositions) {
      for (let row in cargoPositions[layer]) {
        for (let col in cargoPositions[layer][row]) {
          if (cargoPositions[layer][row][col] === id) {
            cargoPositions[layer][row][col] = null;
          }
        }
      }
    }
  });
  
  updateCargoList();
  updateStats();
  updateVanVisualization(); // ОБНОВЛЕНИЕ ОТОБРАЖЕНИЯ ГРУЗОВ
  updateFrontView(); // ОБНОВЛЕНИЕ ВИДА СПЕРЕДИ
  showNotification(`Груз "${name}" удален`, 'warning');
}

// ОЧИСТКА ВСЕХ ГРУЗОВ
function clearAllCargo() {
  if (visualCargoList.length === 0) return;
  
  if (confirm('Удалить все грузы?')) {
    visualCargoList = [];
    
    // СБРОС ВСЕХ ПОЗИЦИЙ
    if (selectedVanType) {
      const van = vanData[selectedVanType];
      initCargoPositions(van);
    }
    
    cargoCounter = 1;
    updateCargoList();
    updateStats();
    updateVanVisualization(); // ОБНОВЛЕНИЕ ОТОБРАЖЕНИЯ ГРУЗОВ
    updateFrontView(); // ОБНОВЛЕНИЕ ВИДА СПЕРЕДИ
    showNotification('Все грузы удалены', 'warning');
  }
}

// Оптимизация загрузки
function calculateOptimization() {
  if (!selectedVanType) {
    showNotification('Сначала выберите фургон!', 'error');
    return;
  }
  
  if (visualCargoList.length === 0) {
    showNotification('Добавьте хотя бы один груз!', 'error');
    return;
  }
  
  const van = vanData[selectedVanType];
  const vanVolume = (van.length * van.width * van.height) / 1000000;
  const totalVolume = visualCargoList.reduce((sum, cargo) => sum + cargo.volume, 0);
  const totalWeight = visualCargoList.reduce((sum, cargo) => sum + cargo.weight, 0);
  const efficiency = Math.min(100, (totalVolume / vanVolume) * 100);
  
  // Анализ распределения грузов
  const heavyCount = visualCargoList.filter(c => c.weightCategory === 'heavy').length;
  const mediumCount = visualCargoList.filter(c => c.weightCategory === 'medium').length;
  const lightCount = visualCargoList.filter(c => c.weightCategory === 'light').length;
  const fragileCount = visualCargoList.filter(c => c.fragile).length;
  const irregularCount = visualCargoList.filter(c => c.shape === 'irregular').length;
  const verticalCount = visualCargoList.filter(c => c.orientation === 'vertical').length;
  const horizontalCount = visualCargoList.filter(c => c.orientation === 'horizontal').length;
  
  let message = `Эффективность загрузки: ${efficiency.toFixed(1)}%\n`;
  message += `Общий вес: ${totalWeight.toFixed(1)} кг\n`;
  message += `Грузов: ${visualCargoList.length} (Тяжелых: ${heavyCount}, Средних: ${mediumCount}, Легких: ${lightCount})\n`;
  message += `Ориентация: Вертикальных: ${verticalCount}, Горизонтальных: ${horizontalCount}\n`;
  message += `Хрупких грузов: ${fragileCount}\n`;
  message += `Нестандартных грузов: ${irregularCount}`;
  
  let type = 'success';
  
  // Проверка правильности размещения хрупких грузов
  let fragileWarning = '';
  if (fragileCount > 0) {
    // Проверяем, нет ли грузов на хрупких
    for (let cargo of visualCargoList) {
      if (cargo.fragile && cargo.position && cargo.position.layer > 0) {
        // Проверяем, есть ли что-то над этим хрупким грузом
        const van = vanData[selectedVanType];
        const gridRows = Math.ceil(van.length / cellSize);
        const gridCols = Math.ceil(van.width / cellSize);
        
        // Находим позиции этого груза
        const startRow = Math.floor((100 - cargo.position.top - cargo.position.height) * gridRows / 100);
        const startCol = Math.floor(cargo.position.left * gridCols / 100);
        const rowsNeeded = Math.floor(cargo.position.height * gridRows / 100);
        const colsNeeded = Math.floor(cargo.position.width * gridCols / 100);
        
        // Проверяем слои выше
        for (let layer = cargo.position.layer + 1; layer < van.maxLayers; layer++) {
          for (let r = startRow; r < startRow + rowsNeeded; r++) {
            for (let c = startCol; c < startCol + colsNeeded; c++) {
              if (cargoPositions[layer] && cargoPositions[layer][r] && cargoPositions[layer][r][c]) {
                fragileWarning = '\n\nВНИМАНИЕ: На хрупкий груз поставлен другой груз!';
                type = 'warning';
                break;
              }
            }
            if (fragileWarning) break;
          }
          if (fragileWarning) break;
        }
      }
    }
  }
  
  // Проверка вертикальных грузов
  if (verticalCount > 0) {
    message += '\n\nВертикальные грузы закреплены на нижнем слое.';
  }
  
  if (efficiency > 90) {
    message += '\n\nОтличная загрузка! Максимально эффективное использование пространства.' + fragileWarning;
  } else if (efficiency > 70) {
    message += '\n\nХорошая загрузка! Можно добавить еще грузов.' + fragileWarning;
  } else if (efficiency > 40) {
    message += '\n\nСредняя загрузка. Есть возможность оптимизации.' + fragileWarning;
    type = 'warning';
  } else {
    message += '\n\nНизкая эффективность. Рекомендуется перераспределить грузы.' + fragileWarning;
    type = 'warning';
  }
  
  showNotification(message, type);
}

// Сброс калькулятора
// Сброс калькулятора
function resetVisualCalculator() {
  selectedVanType = null;
  visualCargoList = [];
  cargoPositions = {};
  cargoCounter = 1;
  selectedShape = 'rectangle';
  orientationMode = 'horizontal'; // Сброс ориентации
  
  // БЕЗОПАСНО проверяем наличие элементов перед доступом к classList
  const vanOptions = document.querySelectorAll('.van-option');
  if (vanOptions.length > 0) {
    vanOptions.forEach(option => {
      option.classList.remove('selected');
    });
  }
  
  const shapeBtns = document.querySelectorAll('.shape-btn');
  if (shapeBtns.length > 0) {
    shapeBtns.forEach(btn => {
      btn.classList.remove('active');
    });
    const rectangleBtn = document.querySelector('.shape-btn[data-shape="rectangle"]');
    if (rectangleBtn) {
      rectangleBtn.classList.add('active');
    }
  }
  
  // БЕЗОПАСНО проверяем кнопки ориентации
  const orientationBtns = document.querySelectorAll('.orientation-btn');
  if (orientationBtns.length > 0) {
    orientationBtns.forEach(btn => {
      btn.classList.remove('active');
    });
    const horizontalBtn = document.querySelector('.orientation-btn[data-orientation="horizontal"]');
    if (horizontalBtn) {
      horizontalBtn.classList.add('active');
    }
  }
  
  // БЕЗОПАСНО обновляем текстовые поля
  const currentVanTypeEl = document.getElementById('current-van-type');
  if (currentVanTypeEl) {
    currentVanTypeEl.textContent = 'Не выбран';
  }
  
  const currentVanDimensionsEl = document.getElementById('current-van-dimensions');
  if (currentVanDimensionsEl) {
    currentVanDimensionsEl.textContent = '0×0×0 м';
  }
  
  const currentVanVolumeEl = document.getElementById('current-van-volume');
  if (currentVanVolumeEl) {
    currentVanVolumeEl.textContent = '0 м³';
  }
  
  const loadedVolumeEl = document.getElementById('loaded-volume');
  if (loadedVolumeEl) {
    loadedVolumeEl.textContent = '0 м³ (0%)';
  }
  
  const freeVolumeEl = document.getElementById('free-volume');
  if (freeVolumeEl) {
    freeVolumeEl.textContent = '0 м³';
  }
  
  const totalWeightEl = document.getElementById('total-weight');
  if (totalWeightEl) {
    totalWeightEl.textContent = '0 кг';
  }
  
  // БЕЗОПАСНО сбрасываем поля ввода
  const cargoNameEl = document.getElementById('cargo-name');
  if (cargoNameEl) {
    cargoNameEl.value = 'Коробка';
  }
  
  const cargoLengthEl = document.getElementById('cargo-length');
  if (cargoLengthEl) {
    cargoLengthEl.value = '60';
  }
  
  const cargoWidthEl = document.getElementById('cargo-width');
  if (cargoWidthEl) {
    cargoWidthEl.value = '40';
  }
  
  const cargoHeightEl = document.getElementById('cargo-height');
  if (cargoHeightEl) {
    cargoHeightEl.value = '50';
  }
  
  const cargoWeightEl = document.getElementById('cargo-weight');
  if (cargoWeightEl) {
    cargoWeightEl.value = '5';
  }
  
  const cargoFragileEl = document.getElementById('cargo-fragile');
  if (cargoFragileEl) {
    cargoFragileEl.checked = false;
  }
  
  const cargoQuantityEl = document.getElementById('cargo-quantity');
  if (cargoQuantityEl) {
    cargoQuantityEl.value = '1';
  }
  
  updateWeightIndicator();
  updateCargoList();
  updateStats();
  updateVanVisualization();
  
  // БЕЗОПАСНО обновляем вид спереди
  const frontView = document.getElementById('van-front-view');
  if (frontView) {
    frontView.innerHTML = `
      <div class="placeholder-visual">
        <i class="fas fa-eye"></i>
        <p>Выберите фургон и добавьте грузы</p>
      </div>
    `;
  }
}

function calculateCenterOfGravity() {
  if (visualCargoList.length === 0) return null;

  let totalMass = 0;
  let momentX = 0; // Момент по ширине (Left-Right)
  let momentY = 0; // Момент по длине (Front-Back)
  let momentZ = 0; // Момент по высоте (Up-Down)

  // Перебираем все грузы
  visualCargoList.forEach(cargo => {
    if (!cargo.physicalPos) return;

    // Рассчитываем центр КОНКРЕТНОЙ коробки (в см)
    // cellSize - это размер клетки
    // Центр по X (ширина): (начало_колонки + половина_ширины_коробки) * размер_клетки
    const boxCenterX = (cargo.physicalPos.col + cargo.physicalPos.colsNeeded / 2) * cellSize; 
    // Центр по Y (длина): (начало_ряда + половина_длины_коробки) * размер_клетки
    const boxCenterY = (cargo.physicalPos.row + cargo.physicalPos.rowsNeeded / 2) * cellSize; 
    // Центр по Z (высота): Высота всех слоев под ним + половина высоты этой коробки
    // Для вертикальных грузов центр выше
    let boxCenterZ;
    if (cargo.orientation === 'vertical') {
      boxCenterZ = cargo.height / 2; // Вертикальный груз стоит на полу
    } else {
      boxCenterZ = (cargo.physicalPos.layer * cargo.height) + (cargo.height / 2);
    }

    // Добавляем к общим моментам (Масса * Плечо)
    totalMass += cargo.weight;
    momentX += cargo.weight * boxCenterX;
    momentY += cargo.weight * boxCenterY;
    momentZ += cargo.weight * boxCenterZ;
  });

  if (totalMass === 0) return null;

  // Итоговые координаты ЦМ всей системы
  const cmX = momentX / totalMass;
  const cmY = momentY / totalMass;
  const cmZ = momentZ / totalMass;

  return { x: cmX, y: cmY, z: cmZ, mass: totalMass };
}

function checkStability() {
  if (!selectedVanType) return;
  const van = vanData[selectedVanType];
  const cm = calculateCenterOfGravity();

  if (!cm) {
    showNotification("Фургон пуст! Центр масс не определен.", "warning");
    return;
  }

  // 1. Проверка высоты (Z)
  // Центр масс не должен быть выше 50% высоты фургона (условно)
  const heightRatio = (cm.z / van.height) * 100;
  let heightStatus = "Норма";
  if (heightRatio > 60) heightStatus = "ОПАСНО ВЫСОКО ⚠️";
  else if (heightRatio > 45) heightStatus = "Высоковато";

  // 2. Проверка смещения по ширине (X)
  // Должен быть по центру (van.width / 2)
  const vanCenterX = van.width / 2;
  const deviationX = Math.abs(cm.x - vanCenterX);
  const deviationPercentX = (deviationX / van.width) * 100;
  
  let latStatus = "Центр";
  if (deviationPercentX > 15) latStatus = "КРЕН НА БОРТ ⚠️";

  const msg = `
    ⚖️ ЦЕНТР МАСС:
    Высота: ${cm.z.toFixed(1)} см (${heightStatus})
    Смещение: ${deviationX.toFixed(1)} см от центра (${latStatus})
    
    Вердикт: ${ (heightRatio > 60 || deviationPercentX > 15) ? "ОПАСНОСТЬ ОПРОКИДЫВАНИЯ!" : "Устойчив ✅" }
  `;
  
  // Цвет уведомления
  const type = (heightRatio > 60 || deviationPercentX > 15) ? "error" : "success";
  
  showNotification(msg, type);
}

// ДОБАВИТЬ CSS ДЛЯ ОРИЕНТАЦИИ
const orientationStyles = `
<style>
.orientation-toggle {
  margin-bottom: 15px;
  display: flex;
  gap: 10px;
}

.orientation-btn {
  flex: 1;
  padding: 10px 15px;
  border: 2px solid #ddd;
  border-radius: 5px;
  background: white;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-weight: 500;
  transition: all 0.3s;
}

.orientation-btn:hover {
  border-color: #4CAF50;
}

.orientation-btn.active {
  border-color: #4CAF50;
  background: #4CAF50;
  color: white;
}

.orientation-icon {
  font-size: 16px;
  margin-bottom: 2px;
}

.cargo-vertical {
  box-shadow: inset 0 0 10px rgba(0,0,0,0.1);
}

.cargo-horizontal {
  box-shadow: inset 0 0 5px rgba(0,0,0,0.05);
}

.orientation-indicator {
  position: absolute;
  bottom: 2px;
  right: 2px;
  font-size: 10px;
  background: rgba(255,255,255,0.7);
  border-radius: 2px;
  padding: 1px 3px;
}

.cargo-color .orientation-icon {
  position: absolute;
  bottom: 2px;
  left: 2px;
  font-size: 10px;
  background: rgba(255,255,255,0.7);
  border-radius: 2px;
  padding: 1px 3px;
}

.cargo-front-view.cargo-vertical {
  border-left: 3px solid rgba(0,0,0,0.5) !important;
  border-right: 3px solid rgba(0,0,0,0.5) !important;
}

.cargo-front-view.cargo-horizontal {
  border-top: 2px solid rgba(0,0,0,0.2) !important;
}

.cargo-name {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}
</style>
`;

document.head.insertAdjacentHTML('beforeend', orientationStyles);
// ДОБАВЛЯЕМ CSS ДЛЯ ОТОБРАЖЕНИЯ РИСКА ПОВРЕЖДЕНИЯ
const riskStyles = `
<style>
.risk-indicator {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    margin-left: 5px;
    font-size: 10px;
    font-weight: bold;
    color: white;
}

.risk-low {
    background-color: #4CAF50;
}
.risk-low::after { content: 'L'; }

.risk-medium {
    background-color: #FF9800;
}
.risk-medium::after { content: 'M'; }

.risk-high {
    background-color: #F44336;
}
.risk-high::after { content: 'H'; }

.risk-cargo-item {
    border-left: 4px solid;
}

.risk-low-item {
    border-left-color: #4CAF50;
}

.risk-medium-item {
    border-left-color: #FF9800;
}

.risk-high-item {
    border-left-color: #F44336;
}

.risk-notification {
    position: fixed;
    top: 60px;
    right: 20px;
    padding: 15px 20px;
    border-radius: 5px;
    color: white;
    font-weight: 500;
    box-shadow: 0 5px 15px rgba(0, 0, 0, 0.2);
    z-index: 9999;
    display: none;
    max-width: 400px;
}

.risk-notification.low {
    background: #4CAF50;
}

.risk-notification.medium {
    background: #FF9800;
}

.risk-notification.high {
    background: #F44336;
}
</style>
`;

// ОБНОВЛЯЕМ ФУНКЦИЮ РАСЧЕТА РИСКА ПОВРЕЖДЕНИЯ С УЧЕТОМ РАССТОЯНИЯ ОТ КРАЕВ
function calculateDamageRisk(cargo) {
    if (!cargo) return 'low';
    
    let riskScore = 0;
    
    // 1. Хрупкость груза
    if (cargo.fragile) {
        riskScore += 30;
    }
    
    // 2. Вес груза
    if (cargo.weight >= 20) {
        riskScore += 20; // Тяжелые грузы
    } else if (cargo.weight >= 10) {
        riskScore += 10; // Средние грузы
    }
    
    // 3. Форма груза
    if (cargo.shape === 'irregular') {
        riskScore += 25;
    } else if (cargo.shape === 'cylinder' || cargo.shape === 'sphere') {
        riskScore += 15;
    }
    
    // 4. Высота размещения (слой)
    if (cargo.position && cargo.position.layer > 1) {
        riskScore += cargo.position.layer * 10;
    }
    
    // 5. Ориентация груза
    if (cargo.orientation === 'vertical') {
        riskScore += 20; // Вертикальные грузы менее устойчивы
    }
    
    // 6. РАССТОЯНИЕ ОТ КРАЕВ ФУРГОНА - НОВЫЙ ФАКТОР!
    if (cargo.position && selectedVanType) {
        const van = vanData[selectedVanType];
        const gridRows = Math.ceil(van.length / cellSize);
        const gridCols = Math.ceil(van.width / cellSize);
        
        // Находим позиции этого груза
        const startRow = Math.floor((100 - cargo.position.top - cargo.position.height) * gridRows / 100);
        const startCol = Math.floor(cargo.position.left * gridCols / 100);
        const rowsNeeded = Math.floor(cargo.position.height * gridRows / 100);
        const colsNeeded = Math.floor(cargo.position.width * gridCols / 100);
        
        // Расчет расстояния до краев (в ячейках сетки)
        const distanceToFront = startRow; // До передней стенки (ряды от начала)
        const distanceToBack = gridRows - (startRow + rowsNeeded); // До задней стенки
        const distanceToLeft = startCol; // До левого борта
        const distanceToRight = gridCols - (startCol + colsNeeded); // До правого борта
        
        // Находим минимальное расстояние до края фургона
        const minDistanceToEdge = Math.min(
            distanceToFront, 
            distanceToBack, 
            distanceToLeft, 
            distanceToRight
        );
        
        // Если груз слишком далеко от краев - повышаем риск
        // Большое расстояние от края = груз может "гулять" при движении
        if (minDistanceToEdge >= 3) { // 3 ячейки или больше от края
            riskScore += 15; // Груз в центре - может смещаться при поворотах
            
            // Если груз еще и хрупкий и в центре - двойной риск!
            if (cargo.fragile) {
                riskScore += 10;
            }
        }
        
        // Если груз очень близко к краю - тоже риск (может биться о стенку)
        if (minDistanceToEdge <= 1) { // Вплотную к стенке
            riskScore += 20; // Может биться о стенку при вибрации
        }
        
        // Груз у боковой стенки - особенно при поворотах
        if (distanceToLeft <= 1 || distanceToRight <= 1) {
            riskScore += 25; // Высокий риск удара о боковину при повороте
            
            // Дополнительный риск для длинных грузов у стенки
            if (colsNeeded >= 3 || rowsNeeded >= 3) {
                riskScore += 10;
            }
        }
    }
    
    // 7. Проверка соседних грузов
    if (cargo.position && selectedVanType) {
        const van = vanData[selectedVanType];
        const gridRows = Math.ceil(van.length / cellSize);
        const gridCols = Math.ceil(van.width / cellSize);
        
        // Находим позиции этого груза
        const startRow = Math.floor((100 - cargo.position.top - cargo.position.height) * gridRows / 100);
        const startCol = Math.floor(cargo.position.left * gridCols / 100);
        const rowsNeeded = Math.floor(cargo.position.height * gridRows / 100);
        const colsNeeded = Math.floor(cargo.position.width * gridCols / 100);
        
        // Проверяем соседние клетки
        for (let r = Math.max(0, startRow - 1); r < Math.min(gridRows, startRow + rowsNeeded + 1); r++) {
            for (let c = Math.max(0, startCol - 1); c < Math.min(gridCols, startCol + colsNeeded + 1); c++) {
                if (r >= startRow && r < startRow + rowsNeeded && 
                    c >= startCol && c < startCol + colsNeeded) {
                    continue; // Пропускаем клетки самого груза
                }
                
                const neighborId = cargoPositions[cargo.position.layer]?.[r]?.[c];
                if (neighborId) {
                    const neighbor = visualCargoList.find(item => item.id === neighborId);
                    if (neighbor && neighbor.weight > cargo.weight * 1.5) {
                        riskScore += 20; // Рядом тяжелый груз
                    }
                    if (neighbor && !cargo.fragile && neighbor.fragile) {
                        riskScore += 15; // Рядом хрупкий груз
                    }
                }
            }
        }
    }
    
    // 8. Проверка груза сверху
    if (cargo.position && cargo.position.layer < vanData[selectedVanType]?.maxLayers - 1) {
        const layerAbove = cargo.position.layer + 1;
        const van = vanData[selectedVanType];
        const gridRows = Math.ceil(van.length / cellSize);
        const gridCols = Math.ceil(van.width / cellSize);
        
        const startRow = Math.floor((100 - cargo.position.top - cargo.position.height) * gridRows / 100);
        const startCol = Math.floor(cargo.position.left * gridCols / 100);
        const rowsNeeded = Math.floor(cargo.position.height * gridRows / 100);
        const colsNeeded = Math.floor(cargo.position.width * gridCols / 100);
        
        // Проверяем, есть ли грузы сверху
        for (let r = startRow; r < startRow + rowsNeeded; r++) {
            for (let c = startCol; c < startCol + colsNeeded; c++) {
                const cargoAboveId = cargoPositions[layerAbove]?.[r]?.[c];
                if (cargoAboveId) {
                    const cargoAbove = visualCargoList.find(item => item.id === cargoAboveId);
                    if (cargoAbove && cargoAbove.weight > cargo.weight) {
                        riskScore += 25; // Сверху более тяжелый груз
                    }
                }
            }
        }
    }
    
    // Определяем уровень риска
    if (riskScore >= 70) return 'high';
    if (riskScore >= 35) return 'medium';
    return 'low';
}

// ОБНОВЛЯЕМ ВСПОМОГАТЕЛЬНУЮ ФУНКЦИЮ ДЛЯ ОПРЕДЕЛЕНИЯ ПРИЧИНЫ РИСКА
function getRiskReason(cargo, riskLevel) {
    const reasons = [];
    
    if (cargo.fragile) {
        reasons.push('хрупкий груз');
    }
    
    if (cargo.weight >= 20) {
        reasons.push('тяжелый груз');
    }
    
    if (cargo.shape === 'irregular') {
        reasons.push('нестандартная форма');
    }
    
    if (cargo.position && cargo.position.layer > 1) {
        reasons.push('высокое расположение');
    }
    
    if (cargo.orientation === 'vertical') {
        reasons.push('вертикальная ориентация');
    }
    
    // НОВОЕ: Проверка расстояния от краев
    if (cargo.position && selectedVanType) {
        const van = vanData[selectedVanType];
        const gridRows = Math.ceil(van.length / cellSize);
        const gridCols = Math.ceil(van.width / cellSize);
        
        const startRow = Math.floor((100 - cargo.position.top - cargo.position.height) * gridRows / 100);
        const startCol = Math.floor(cargo.position.left * gridCols / 100);
        const rowsNeeded = Math.floor(cargo.position.height * gridRows / 100);
        const colsNeeded = Math.floor(cargo.position.width * gridCols / 100);
        
        const distanceToFront = startRow;
        const distanceToBack = gridRows - (startRow + rowsNeeded);
        const distanceToLeft = startCol;
        const distanceToRight = gridCols - (startCol + colsNeeded);
        
        const minDistanceToEdge = Math.min(distanceToFront, distanceToBack, distanceToLeft, distanceToRight);
        
        if (minDistanceToEdge >= 3) {
            reasons.push('большое расстояние от краёв (может смещаться при поворотах)');
        }
        
        if (distanceToLeft <= 1 || distanceToRight <= 1) {
            reasons.push('близко к боковой стенке (риск удара при повороте)');
        }
        
        if (minDistanceToEdge <= 1) {
            reasons.push('вплотную к стенке (может биться при вибрации)');
        }
    }
    
    if (reasons.length === 0) {
        return 'неопределенный риск';
    }
    
    return reasons.join(', ');
}

// ОБНОВЛЯЕМ ФУНКЦИЮ ПРОВЕРКИ РИСКА ДЛЯ ПОКАЗА ВИЗУАЛИЗАЦИИ
// ВОССТАНАВЛИВАЕМ И ДОПОЛНЯЕМ КОД ДЛЯ КНОПКИ ПРОВЕРКИ РИСКА

// 1. СНАЧАЛА ОПРЕДЕЛЯЕМ ВСЕ НЕОБХОДИМЫЕ ФУНКЦИИ (они уже у вас есть в коде)

// 2. ДОБАВЛЯЕМ CSS СТИЛИ ДЛЯ КНОПКИ И ИНДИКАТОРОВ
const riskButtonStyles = `
<style>
#check-risk-btn {
    background: linear-gradient(45deg, #FF6B6B, #FF8E53);
    border: none;
    color: white;
    padding: 12px 20px;
    border-radius: 8px;
    cursor: pointer;
    font-weight: 500;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    transition: all 0.3s ease;
    margin: 5px;
    flex: 1;
}

#check-risk-btn:hover {
    background: linear-gradient(45deg, #FF5252, #FF7B3A);
    transform: translateY(-2px);
    box-shadow: 0 5px 15px rgba(255, 107, 107, 0.3);
}


.action-buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 20px;
}

.action-buttons .btn {
    flex: 1;
    min-width: 200px;
}

/* Индикаторы риска в списке грузов */
.risk-indicator {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    margin-left: 8px;
    font-size: 10px;
    font-weight: bold;
    color: white;
}

.risk-low {
    background-color: #4CAF50;
}
.risk-low::after { content: 'L'; }

.risk-medium {
    background-color: #FF9800;
}
.risk-medium::after { content: 'M'; }

.risk-high {
    background-color: #F44336;
}
.risk-high::after { content: 'H'; }

.risk-cargo-item {
    border-left: 4px solid;
}

.risk-low-item {
    border-left-color: #4CAF50;
}

.risk-medium-item {
    border-left-color: #FF9800;
}

.risk-high-item {
    border-left-color: #F44336;
}

/* Уведомления о риске */
.risk-notification {
    position: fixed;
    top: 60px;
    right: 20px;
    padding: 15px 20px;
    border-radius: 5px;
    color: white;
    font-weight: 500;
    box-shadow: 0 5px 15px rgba(0, 0, 0, 0.2);
    z-index: 9999;
    display: none;
    max-width: 400px;
    white-space: pre-line;
}

.risk-notification.low {
    background: #4CAF50;
}

.risk-notification.medium {
    background: #FF9800;
}

.risk-notification.high {
    background: #F44336;
}

/* Визуализация расстояний */
.distance-indicator {
    animation: pulse 2s infinite;
    pointer-events: none;
}

@keyframes pulse {
    0% { opacity: 0.7; }
    50% { opacity: 1; }
    100% { opacity: 0.7; }
}

.distance-text {
    position: absolute;
    top: -18px;
    left: 0;
    right: 0;
    text-align: center;
    font-size: 10px;
    font-weight: bold;
    background: rgba(255,255,255,0.9);
    padding: 2px 4px;
    border-radius: 3px;
    z-index: 100;
}
</style>
`;

// 3. ФУНКЦИЯ ДЛЯ ДОБАВЛЕНИЯ КНОПОК В ИНТЕРФЕЙС
// 3. ПРОСТАЯ ФУНКЦИЯ ДЛЯ ДОБАВЛЕНИЯ КНОПОК
function addRiskButtonsToInterface() {
    const actionButtons = document.querySelector('.action-buttons');
    if (!actionButtons) {
        console.log('Контейнер action-buttons не найден, пробуем снова через 500мс');
        setTimeout(addRiskButtonsToInterface, 500);
        return;
    }
    
    // Проверяем, есть ли уже кнопки
    if (document.getElementById('check-risk-btn')) {
        return;
    }
    
    console.log('Добавляем кнопки в action-buttons');
    
    // Создаем кнопки
    const riskButton = document.createElement('button');
    riskButton.id = 'check-risk-btn';
    riskButton.className = 'btn';
    riskButton.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Проверить риск повреждения';
    riskButton.onclick = checkDamageRisk;
    
    const distanceButton = document.createElement('button');
    distanceButton.id = 'show-distance-btn';
    distanceButton.className = 'btn';
    distanceButton.innerHTML = '<i class="fas fa-ruler"></i> Показать расстояния';
    distanceButton.onclick = showEdgeDistanceVisualization;
    
    // Находим кнопку проверки устойчивости
    const checkStabilityBtn = actionButtons.querySelector('[onclick*="checkStability"]');
    
    if (checkStabilityBtn) {
        // Вставляем перед кнопкой проверки устойчивости
        actionButtons.insertBefore(distanceButton, checkStabilityBtn);
        actionButtons.insertBefore(riskButton, checkStabilityBtn);
    } else {
        // Иначе добавляем в конец
        actionButtons.appendChild(riskButton);
        actionButtons.appendChild(distanceButton);
    }
    console.log('Кнопки проверки риска добавлены в интерфейс');
}
  
function addRiskCheckButton() {
    // Ждем пока появится контейнер для кнопок
    const checkContainer = () => {
        const actionButtons = document.querySelector('.action-buttons');
        if (!actionButtons) {
            console.log('Контейнер action-buttons еще не загружен, ждем...');
            setTimeout(checkContainer, 500);
            return;
        }
        
        // Проверяем, есть ли уже кнопка
        if (document.getElementById('check-risk-btn')) {
            console.log('Кнопка уже добавлена');
            return;
        }
        
        console.log('Добавляем кнопку проверки риска');
        
        // Создаем кнопку "Проверить риск повреждения"
        const riskButton = document.createElement('button');
        riskButton.id = 'check-risk-btn';
        riskButton.className = 'btn';
        riskButton.style.background = 'linear-gradient(45deg, #FF6B6B, #FF8E53)';
        riskButton.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Проверить риск повреждения';
        riskButton.onclick = checkDamageRisk;
        
        // Находим кнопку "Проверить устойчивость"
        const stabilityBtn = actionButtons.querySelector('[onclick*="checkStability"]');
        
        if (stabilityBtn) {
            // Вставляем перед кнопкой проверки устойчивости
            actionButtons.insertBefore(riskButton, stabilityBtn);
        } else {
            // Иначе добавляем в конец
            actionButtons.appendChild(riskButton);
        }
        
        console.log('Кнопка проверки риска успешно добавлена');
    };
    
    // Запускаем проверку
    setTimeout(checkContainer, 1000);
}

// 4. ФУНКЦИЯ ДЛЯ ПРОВЕРКИ РИСКА ПОВРЕЖДЕНИЯ (полная версия)
// ФУНКЦИЯ ДЛЯ ДОБАВЛЕНИЯ КНОПКИ ПРОВЕРКИ РИСКА (ТОЛЬКО ОДНА КНОПКА)
function addRiskCheckButton() {
    // Ждем пока появится контейнер для кнопок
    const checkContainer = () => {
        const actionButtons = document.querySelector('.action-buttons');
        if (!actionButtons) {
            console.log('Контейнер action-buttons еще не загружен, ждем...');
            setTimeout(checkContainer, 500);
            return;
        }
        
        // Проверяем, есть ли уже кнопка
        if (document.getElementById('check-risk-btn')) {
            console.log('Кнопка уже добавлена');
            return;
        }
        
        console.log('Добавляем кнопку проверки риска');
        
        // Создаем кнопку "Проверить риск повреждения"
        const riskButton = document.createElement('button');
        riskButton.id = 'check-risk-btn';
        riskButton.className = 'btn';
        riskButton.style.background = 'linear-gradient(45deg, #FF6B6B, #FF8E53)';
        riskButton.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Проверить риск повреждения';
        riskButton.onclick = checkDamageRisk;
        
        // Находим кнопку "Проверить устойчивость"
        const stabilityBtn = actionButtons.querySelector('[onclick*="checkStability"]');
        
        if (stabilityBtn) {
            // Вставляем перед кнопкой проверки устойчивости
            actionButtons.insertBefore(riskButton, stabilityBtn);
        } else {
            // Иначе добавляем в конец
            actionButtons.appendChild(riskButton);
        }
        
        console.log('Кнопка проверки риска успешно добавлена');
    };
    
    // Запускаем проверку
    setTimeout(checkContainer, 1000);
}

// УПРОЩЕННАЯ ФУНКЦИЯ ПРОВЕРКИ РИСКА (БЕЗ ВИЗУАЛИЗАЦИИ)
function checkDamageRisk() {
    if (visualCargoList.length === 0) {
        showNotification('❌ Нет грузов для проверки риска повреждения', 'warning');
        return;
    }
    
    console.log('Проверка риска повреждения для', visualCargoList.length, 'грузов');
    
    let highRiskCount = 0;
    let mediumRiskCount = 0;
    let lowRiskCount = 0;
    
    const riskyCargo = [];
    const edgeRisks = [];
    
    // Анализируем каждый груз
    visualCargoList.forEach((cargo, index) => {
        const riskLevel = calculateDamageRisk(cargo);
        
        console.log(`Груз ${index + 1}: "${cargo.name}" - риск: ${riskLevel}`);
        
        if (riskLevel === 'high') {
            highRiskCount++;
            riskyCargo.push({
                name: cargo.name,
                reason: getRiskReason(cargo, riskLevel),
                riskLevel: 'high'
            });
        } else if (riskLevel === 'medium') {
            mediumRiskCount++;
        } else {
            lowRiskCount++;
        }
    });
    
    // Создаем или находим элемент уведомления
    let riskNotification = document.getElementById('risk-notification');
    if (!riskNotification) {
        riskNotification = document.createElement('div');
        riskNotification.id = 'risk-notification';
        document.body.appendChild(riskNotification);
    }
    
    // Определяем тип уведомления
    let notificationClass = 'low';
    let notificationTitle = '✅ Риск повреждения грузов: НИЗКИЙ';
    
    if (highRiskCount > 0) {
        notificationClass = 'high';
        notificationTitle = '⚠️ ВНИМАНИЕ: Высокий риск повреждения грузов!';
    } else if (mediumRiskCount > 0) {
        notificationClass = 'medium';
        notificationTitle = '⚠️ Риск повреждения грузов: СРЕДНИЙ';
    }
    
    // Формируем сообщение
    let message = `${notificationTitle}\n\n`;
    message += `• Высокий риск: ${highRiskCount} груз(ов)\n`;
    message += `• Средний риск: ${mediumRiskCount} груз(ов)\n`;
    message += `• Низкий риск: ${lowRiskCount} груз(ов)\n`;
    
    // Добавляем информацию о грузах с высоким риском
    if (riskyCargo.length > 0) {
        message += '\n🔴 Грузы с высоким риском повреждения:\n';
        riskyCargo.forEach((cargo, index) => {
            message += `${index + 1}. "${cargo.name}"\n   Причина: ${cargo.reason}\n`;
        });
        
        message += '\n💡 Рекомендации по улучшению:\n';
        message += '1. Проверьте крепление хрупких грузов\n';
        message += '2. Убедитесь, что тяжелые грузы находятся внизу\n';
        message += '3. Используйте прокладочные материалы между грузами\n';
        message += '4. Проверьте устойчивость вертикальных грузов\n';
        message += '5. Грузы у бортов дополнительно закрепите\n';
        message += '6. Грузы в центре фургона зафиксируйте от смещения\n';
        message += '7. Используйте стяжные ремни для фиксации';
    } else if (mediumRiskCount > 0) {
        message += '\n💡 Рекомендации:\n';
        message += '1. Убедитесь в надежном креплении всех грузов\n';
        message += '2. Проверьте, нет ли грузов в опасных зонах\n';
        message += '3. Используйте защитные материалы при необходимости';
    } else {
        message += '\n✅ Отличная загрузка! Все грузы размещены безопасно.';
    }
    
    // Показываем уведомление
    riskNotification.textContent = message;
    riskNotification.className = `risk-notification ${notificationClass}`;
    riskNotification.style.cssText = `
        position: fixed;
        top: 60px;
        right: 20px;
        padding: 15px 20px;
        border-radius: 5px;
        color: white;
        font-weight: 500;
        box-shadow: 0 5px 15px rgba(0,0,0,0.2);
        z-index: 9999;
        display: block;
        max-width: 400px;
        white-space: pre-line;
        background: ${notificationClass === 'high' ? '#F44336' : notificationClass === 'medium' ? '#FF9800' : '#4CAF50'};
    `;
    
    // Автоматическое скрытие через 10 секунд
    setTimeout(() => {
        if (riskNotification) {
            riskNotification.style.display = 'none';
        }
    }, 10000);
    
    // Обновляем список грузов с индикаторами риска
    updateCargoList();
    
    console.log('Проверка риска завершена');
}

// ПРОСТЫЕ СТИЛИ ДЛЯ КНОПКИ РИСКА
const riskButtonSimpleStyles = `
<style>
#check-risk-btn {
    background: linear-gradient(45deg, #FF6B6B, #FF8E53) !important;
    color: white !important;
    border: none !important;
    margin: 5px !important;
    flex: 1;
    min-width: 200px;
    padding: 12px 20px !important;
    border-radius: 8px !important;
    cursor: pointer;
    font-weight: 500;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    transition: all 0.3s ease;
}

#check-risk-btn:hover {
    background: linear-gradient(45deg, #FF5252, #FF7B3A) !important;
    transform: translateY(-2px);
    box-shadow: 0 5px 15px rgba(255, 107, 107, 0.3);
}

.risk-indicator {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    margin-left: 8px;
    font-size: 10px;
    font-weight: bold;
    color: white;
}

.risk-low { background-color: #4CAF50; }
.risk-low::after { content: 'L'; }

.risk-medium { background-color: #FF9800; }
.risk-medium::after { content: 'M'; }

.risk-high { background-color: #F44336; }
.risk-high::after { content: 'H'; }

.risk-cargo-item {
    border-left: 4px solid;
}

.risk-low-item { border-left-color: #4CAF50; }
.risk-medium-item { border-left-color: #FF9800; }
.risk-high-item { border-left-color: #F44336; }

.risk-notification {
    position: fixed;
    top: 60px;
    right: 20px;
    padding: 15px 20px;
    border-radius: 5px;
    color: white;
    font-weight: 500;
    box-shadow: 0 5px 15px rgba(0, 0, 0, 0.2);
    z-index: 9999;
    display: none;
    max-width: 400px;
    white-space: pre-line;
}

.risk-notification.low { background: #4CAF50; }
.risk-notification.medium { background: #FF9800; }
.risk-notification.high { background: #F44336; }
</style>
`;

// ОБНОВЛЯЕМ ИНИЦИАЛИЗАЦИЮ - ДОБАВЛЯЕМ КНОПКУ ПРИ ОТКРЫТИИ МОДАЛЬНОГО ОКНА
document.addEventListener('DOMContentLoaded', function() {
  const openBtn = document.getElementById('open-visual-calc-btn');
  const modal = document.getElementById('visual-calc-modal');
  
  // Добавляем стили для кнопки риска
  document.head.insertAdjacentHTML('beforeend', riskButtonSimpleStyles);
  
  if (openBtn && modal) {
    openBtn.addEventListener('click', function(e) {
      e.preventDefault();
      modal.classList.add('open');
      resetVisualCalculator();
      
      // ДОБАВЛЯЕМ КНОПКУ ПОСЛЕ ОТКРЫТИЯ МОДАЛЬНОГО ОКНА
      setTimeout(addRiskCheckButton, 500);
    });
  }
});

// 6. ФУНКЦИЯ ДЛЯ ОБНОВЛЕНИЯ СПИСКА ГРУЗОВ С ИНДИКАТОРАМИ РИСКА
// (Убедитесь, что эта функция вызывается при обновлении списка грузов)
// 6. ФУНКЦИЯ ДЛЯ ОБНОВЛЕНИЯ СПИСКА ГРУЗОВ С ИНДИКАТОРАМИ РИСКА
function updateCargoList() {
    const cargoListElement = document.getElementById('cargo-list');
    const countElement = document.querySelector('.cargo-count');
    
    if (visualCargoList.length === 0) {
        cargoListElement.innerHTML = `
            <div class="empty-list">
                <i class="fas fa-box-open"></i>
                <p>Грузы еще не добавлены</p>
            </div>
        `;
        countElement.textContent = '(0)';
        return;
    }
    
    // Группируем грузы по имени
    const groupedCargo = {};
    visualCargoList.forEach(cargo => {
        if (!groupedCargo[cargo.name]) {
            groupedCargo[cargo.name] = {
                count: 0,
                volume: 0,
                weight: 0,
                color: cargo.color,
                fragile: cargo.fragile,
                weightCategory: cargo.weightCategory,
                orientation: cargo.orientation,
                riskLevel: calculateDamageRisk(cargo) // Рассчитываем риск
            };
        }
        groupedCargo[cargo.name].count++;
        groupedCargo[cargo.name].volume += cargo.volume;
        groupedCargo[cargo.name].weight += cargo.weight;
    });
    
    let html = '';
    Object.keys(groupedCargo).forEach(name => {
        const data = groupedCargo[name];
        const weightColor = getWeightColor(data.weightCategory);
        const orientationIcon = data.orientation === 'vertical' ? '↕' : '↔';
        const orientationTitle = data.orientation === 'vertical' ? ' (Вертикально)' : ' (Горизонтально)';
        const riskClass = `risk-${data.riskLevel}`;
        const riskItemClass = `risk-${data.riskLevel}-item`;
        
        html += `
            <div class="cargo-item ${riskItemClass}">
                <div class="cargo-color" style="background-color: ${data.color}">
                    ${data.fragile ? '<div style="position:absolute;top:2px;right:2px;color:#FFC107;font-size:10px;">⚠</div>' : ''}
                    <div class="orientation-icon">${orientationIcon}</div>
                </div>
                <div class="cargo-info">
                    <div class="cargo-name">
                        ${name}${orientationTitle}
                        ${data.fragile ? '<span class="fragile-badge">Хрупкий</span>' : ''}
                        <div class="risk-indicator ${riskClass}" title="Риск повреждения: ${data.riskLevel === 'high' ? 'Высокий' : data.riskLevel === 'medium' ? 'Средний' : 'Низкий'}"></div>
                    </div>
                    <div class="cargo-details">
                        <span class="weight-badge" style="background-color: ${weightColor}"></span>
                        ${data.count} шт. • ${data.volume.toFixed(2)} м³ • ${data.weight.toFixed(1)} кг
                    </div>
                </div>
                <div class="cargo-actions">
                    <button class="btn-small" onclick="removeCargoByName('${name}')" title="Удалить все">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `;
    });
    
    cargoListElement.innerHTML = html;
    countElement.textContent = `(${visualCargoList.length})`;
}

// 8. ОБНОВЛЯЕМ СУЩЕСТВУЮЩУЮ ФУНКЦИЮ addCargo(), ЧТОБЫ ОНА ВЫЗЫВАЛА НОВУЮ ВЕРСИЮ updateCargoList
// Найдите в вашем коде функцию addCargo() и в конце добавьте:
// updateCargoListWithRiskIndicators(); // после updateCargoList();

// 9. ОБНОВЛЯЕМ ФУНКЦИЮ calculateOptimization(), ЧТОБЫ ОНА ТОЖЕ ПОКАЗЫВАЛА ИНФОРМАЦИЮ О РИСКЕ
// В существующей функции calculateOptimization() добавьте после анализа риска:
/*
if (highRiskCount > 0) {
    message += '\n\n⚠️ ВНИМАНИЕ: Обнаружены грузы с высоким риском повреждения!';
    type = 'warning';
    message += '\nНажмите "Проверить риск повреждения" для подробного анализа.';
}
*/

console.log('Код для проверки риска повреждения загружен и готов к использованию');

//Функция обновления интерфейса (шапка сайта)
// Меняет кнопку "Войти" на "Выйти", если пользователь авторизован
function updateAuthUI() {
    const authBtn = document.getElementById('open-login-btn') || document.getElementById('logout-btn');
    const user = userManager.currentUser;

    if (authBtn) {
        if (user) {
            // Если вошли - показываем логин и кнопку выхода
            authBtn.id = 'logout-btn'; // Меняем ID чтобы перебить старые обработчики
            authBtn.innerHTML = `<i class="fas fa-sign-out-alt"></i> Выйти (${user.login})`;
            
            // Удаляем старые обработчики через клонирование
            const newBtn = authBtn.cloneNode(true);
            authBtn.parentNode.replaceChild(newBtn, authBtn);
            
            // Вешаем событие выхода
            newBtn.onclick = function(e) {
                e.preventDefault();
                if (confirm('Выйти из аккаунта?')) {
                    userManager.logout();
                    orderManager.currentUser = null; // Сбрасываем пользователя в калькуляторе
                    updateAuthUI(); // Обновляем вид кнопки
                    resetVisualCalculator(); // Очищаем калькулятор
                    showNotification('Вы вышли из системы', 'warning');
                    
                    // Если открыто окно заказов - закрываем
                    document.getElementById('orders-modal').classList.remove('open');
                }
            };
        } else {
            // Если не вошли - возвращаем кнопку входа
            authBtn.id = 'open-login-btn';
            authBtn.innerHTML = `<i class="fas fa-sign-in-alt"></i> Войти`;
            
            // Удаляем старые обработчики через клонирование
            const newBtn = authBtn.cloneNode(true);
            authBtn.parentNode.replaceChild(newBtn, authBtn);
            
            // Вешаем событие открытия окна
            newBtn.onclick = function(e) {
                e.preventDefault();
                document.getElementById('auth-modal').classList.add('open');
            };
        }
    }
}

// 2. Исправленные обработчики событий
document.addEventListener('DOMContentLoaded', function() {
    
    // Сразу проверяем, может пользователь уже вошел
    updateAuthUI();

    // --- ОБРАБОТКА ВХОДА ---
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        loginForm.addEventListener('submit', function(e) {
            e.preventDefault();
            
            // Берем поля точнее
            const loginInput = this.querySelector('input[type="text"]');
            const passInput = this.querySelector('input[type="password"]');
            
            if (!loginInput || !passInput) return;

            const result = userManager.login(loginInput.value, passInput.value);
            
            if (result.success) {
                showNotification('Вход выполнен успешно!', 'success');
                document.getElementById('auth-modal').classList.remove('open');
                
                // ВАЖНО: Сообщаем менеджеру заказов, кто вошел
                orderManager.currentUser = result.user;
                
                // Обновляем кнопку в шапке
                updateAuthUI();
                
                // Очищаем поля формы
                this.reset();
            } else {
                showNotification(result.message, 'error');
                passInput.value = ''; // Сброс пароля при ошибке
            }
        });
    }

    // --- ОБРАБОТКА РЕГИСТРАЦИИ ---
    const regForm = document.getElementById('register-form');
    if (regForm) {
        regForm.addEventListener('submit', function(e) {
            e.preventDefault();
            
            const inputs = this.querySelectorAll('input');
            const login = inputs[0].value.trim();
            const email = inputs[1].value.trim();
            const password = inputs[2].value;
            const confirmPass = inputs[3].value; // Поле "Повторите пароль"

            // Валидация
            if (!login || !email || !password) {
                showNotification('Заполните все поля!', 'error');
                return;
            }

            if (password !== confirmPass) {
                showNotification('Пароли не совпадают!', 'error');
                inputs[2].value = '';
                inputs[3].value = '';
                return;
            }

            if (password.length < 4) {
                showNotification('Пароль слишком короткий (минимум 4 символа)', 'error');
                return;
            }
            
            // Пытаемся зарегистрировать
            const result = userManager.register({
                login,
                email,
                password
            });
            
            if (result.success) {
                showNotification('Регистрация успешна! Теперь войдите.', 'success');
                this.reset();
                switchTab('login'); // Переключаем вкладку на вход
                
                // Для удобства сразу подставляем логин в форму входа
                const loginInput = document.querySelector('#login-form input[type="text"]');
                if (loginInput) loginInput.value = login;
                
            } else {
                showNotification(result.message, 'error');
            }
        });
    }
});