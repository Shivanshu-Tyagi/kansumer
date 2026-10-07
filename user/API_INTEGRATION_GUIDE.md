# API Integration Guide

## Overview

This guide explains how to integrate your backend API with this e-commerce frontend application.

## Environment Setup

1. Create a `.env` file in the root directory:

```bash
cp .env.example .env
```

2. Update the API base URL:

```bash
VITE_API_BASE_URL=https://your-backend-api.com/api/v1
```

## API Endpoints Required

### Authentication Endpoints

#### POST /auth/login
**Request:**
```json
{
  "email": "user@example.com",
  "password": "password123"
}
```

**Response:**
```json
{
  "token": "jwt-token-here",
  "user": {
    "id": "user-id",
    "name": "John Doe",
    "email": "user@example.com"
  }
}
```

#### POST /auth/signup
**Request:**
```json
{
  "name": "John Doe",
  "email": "user@example.com",
  "password": "password123"
}
```

**Response:**
```json
{
  "token": "jwt-token-here",
  "user": {
    "id": "user-id",
    "name": "John Doe",
    "email": "user@example.com"
  }
}
```

#### GET /auth/profile
**Headers:**
```
Authorization: Bearer {token}
```

**Response:**
```json
{
  "id": "user-id",
  "name": "John Doe",
  "email": "user@example.com",
  "phone": "+1234567890",
  "address": "123 Main St",
  "city": "New York",
  "state": "NY",
  "zipCode": "10001"
}
```

#### PUT /auth/profile
**Headers:**
```
Authorization: Bearer {token}
```

**Request:**
```json
{
  "name": "John Doe",
  "phone": "+1234567890",
  "address": "123 Main St",
  "city": "New York",
  "state": "NY",
  "zipCode": "10001"
}
```

**Response:**
```json
{
  "id": "user-id",
  "name": "John Doe",
  "email": "user@example.com",
  "phone": "+1234567890",
  "address": "123 Main St",
  "city": "New York",
  "state": "NY",
  "zipCode": "10001"
}
```

### Products Endpoints

#### GET /products
**Query Parameters:**
- `page` (number, default: 1)
- `limit` (number, default: 12)
- `category` (string, optional)
- `minPrice` (number, optional)
- `maxPrice` (number, optional)
- `rating` (number, optional)
- `search` (string, optional)
- `sortBy` (string: "newest", "price-low", "price-high", "rating")

**Response:**
```json
{
  "products": [
    {
      "id": "product-id",
      "name": "Product Name",
      "price": 99.99,
      "image": "image-url",
      "rating": 4.5,
      "reviews": 128,
      "category": "Electronics",
      "inStock": true
    }
  ],
  "total": 100,
  "page": 1,
  "totalPages": 9
}
```

#### GET /products/:id
**Response:**
```json
{
  "id": "product-id",
  "name": "Product Name",
  "price": 99.99,
  "image": "image-url",
  "rating": 4.5,
  "reviews": 128,
  "category": "Electronics",
  "description": "Product description",
  "features": [
    "Feature 1",
    "Feature 2"
  ],
  "inStock": true
}
```

#### GET /categories
**Response:**
```json
[
  {
    "id": "category-id",
    "name": "Electronics",
    "image": "category-image-url"
  }
]
```

#### GET /products/featured
**Response:**
```json
[
  {
    "id": "product-id",
    "name": "Product Name",
    "price": 99.99,
    "image": "image-url",
    "rating": 4.5,
    "reviews": 128,
    "category": "Electronics"
  }
]
```

#### GET /products/new-arrivals
**Response:** Same as featured products

### Cart Endpoints

#### GET /cart
**Headers:**
```
Authorization: Bearer {token}
```

**Response:**
```json
{
  "items": [
    {
      "id": "cart-item-id",
      "productId": "product-id",
      "name": "Product Name",
      "price": 99.99,
      "image": "image-url",
      "quantity": 2
    }
  ]
}
```

#### POST /cart
**Headers:**
```
Authorization: Bearer {token}
```

**Request:**
```json
{
  "productId": "product-id",
  "quantity": 1
}
```

**Response:**
```json
{
  "items": [
    {
      "id": "cart-item-id",
      "productId": "product-id",
      "name": "Product Name",
      "price": 99.99,
      "image": "image-url",
      "quantity": 1
    }
  ]
}
```

#### PUT /cart/:itemId
**Headers:**
```
Authorization: Bearer {token}
```

**Request:**
```json
{
  "quantity": 3
}
```

**Response:** Same as POST /cart

#### DELETE /cart/:itemId
**Headers:**
```
Authorization: Bearer {token}
```

**Response:**
```json
{
  "message": "Item removed from cart"
}
```

### Orders Endpoints

#### POST /orders
**Headers:**
```
Authorization: Bearer {token}
```

**Request:**
```json
{
  "items": [
    {
      "productId": "product-id",
      "quantity": 2,
      "price": 99.99
    }
  ],
  "shippingAddress": {
    "fullName": "John Doe",
    "email": "user@example.com",
    "phone": "+1234567890",
    "address": "123 Main St",
    "city": "New York",
    "state": "NY",
    "zipCode": "10001",
    "country": "United States"
  },
  "paymentMethod": "cod",
  "subtotal": 199.98,
  "shipping": 9.99,
  "tax": 15.99,
  "total": 225.96
}
```

**Response:**
```json
{
  "id": "order-id",
  "orderNumber": "ORD-1001",
  "status": "Processing",
  "createdAt": "2026-04-15T10:30:00Z",
  "total": 225.96
}
```

#### GET /orders
**Headers:**
```
Authorization: Bearer {token}
```

**Response:**
```json
[
  {
    "id": "order-id",
    "orderNumber": "ORD-1001",
    "date": "2026-04-15",
    "status": "Delivered",
    "total": 225.96,
    "items": 3
  }
]
```

#### GET /orders/:id
**Headers:**
```
Authorization: Bearer {token}
```

**Response:**
```json
{
  "id": "order-id",
  "orderNumber": "ORD-1001",
  "date": "2026-04-15",
  "status": "Delivered",
  "items": [
    {
      "productId": "product-id",
      "name": "Product Name",
      "price": 99.99,
      "quantity": 2,
      "image": "image-url"
    }
  ],
  "shippingAddress": {
    "fullName": "John Doe",
    "address": "123 Main St",
    "city": "New York",
    "state": "NY",
    "zipCode": "10001"
  },
  "paymentMethod": "cod",
  "subtotal": 199.98,
  "shipping": 9.99,
  "tax": 15.99,
  "total": 225.96
}
```

#### GET /orders/:id/track
**Headers:**
```
Authorization: Bearer {token}
```

**Response:**
```json
{
  "orderId": "order-id",
  "orderNumber": "ORD-1001",
  "status": "In Transit",
  "estimatedDelivery": "2026-04-20",
  "currentLocation": "Distribution Center, New York",
  "timeline": [
    {
      "status": "Order Placed",
      "date": "2026-04-15T10:30:00Z",
      "description": "Your order has been confirmed",
      "completed": true
    },
    {
      "status": "Processing",
      "date": "2026-04-15T14:15:00Z",
      "description": "Order is being prepared",
      "completed": true
    },
    {
      "status": "Shipped",
      "date": "2026-04-16T09:00:00Z",
      "description": "Package has been shipped",
      "completed": true
    },
    {
      "status": "In Transit",
      "date": "2026-04-17T11:45:00Z",
      "description": "Package is on the way",
      "completed": true
    },
    {
      "status": "Out for Delivery",
      "date": null,
      "description": "Package is out for delivery",
      "completed": false
    },
    {
      "status": "Delivered",
      "date": null,
      "description": "Package has been delivered",
      "completed": false
    }
  ]
}
```

### Reviews Endpoints

#### GET /products/:productId/reviews
**Response:**
```json
[
  {
    "id": "review-id",
    "author": "John D.",
    "rating": 5,
    "date": "2026-04-10",
    "comment": "Great product!"
  }
]
```

#### POST /products/:productId/reviews
**Headers:**
```
Authorization: Bearer {token}
```

**Request:**
```json
{
  "rating": 5,
  "comment": "Great product!"
}
```

**Response:**
```json
{
  "id": "review-id",
  "author": "John D.",
  "rating": 5,
  "date": "2026-04-15",
  "comment": "Great product!"
}
```

## Error Handling

All API errors should follow this format:

```json
{
  "message": "Error message here",
  "errors": {
    "field1": "Field-specific error message",
    "field2": "Another error message"
  }
}
```

### Common HTTP Status Codes

- `200` - Success
- `201` - Created
- `400` - Bad Request
- `401` - Unauthorized
- `403` - Forbidden
- `404` - Not Found
- `422` - Validation Error
- `500` - Internal Server Error

## Authentication

The app uses JWT (JSON Web Tokens) for authentication:

1. User logs in → Backend returns JWT token
2. Token is stored in `localStorage`
3. Token is sent with every API request in the `Authorization` header
4. If token is invalid/expired (401 response), user is redirected to login

## CORS Configuration

Make sure your backend allows requests from your frontend domain:

```javascript
// Example for Express.js
app.use(cors({
  origin: 'https://your-frontend-domain.com',
  credentials: true
}));
```

## Rate Limiting

Consider implementing rate limiting on your backend to prevent abuse:

- Login/Signup: 5 requests per 15 minutes
- General API: 100 requests per 15 minutes per user

## Testing the Integration

1. Start your backend server
2. Update `.env` with your backend URL
3. Test each feature:
   - Login/Signup
   - Browse products
   - Add to cart
   - Checkout
   - View orders
   - Track orders

## Troubleshooting

### Issue: CORS errors
**Solution:** Configure CORS on your backend to allow your frontend domain

### Issue: 401 Unauthorized
**Solution:** Check if JWT token is being sent correctly in headers

### Issue: Network errors
**Solution:** Verify backend URL in `.env` file is correct

### Issue: Data not displaying
**Solution:** Check API response format matches the expected format

## Security Best Practices

1. **Use HTTPS** in production
2. **Validate all inputs** on the backend
3. **Implement rate limiting**
4. **Use secure JWT tokens** with short expiration times
5. **Never expose sensitive data** in API responses
6. **Implement CSRF protection**
7. **Sanitize user inputs** to prevent XSS attacks
8. **Use prepared statements** to prevent SQL injection

## Next Steps

1. Set up your backend API
2. Configure environment variables
3. Test each endpoint
4. Deploy both frontend and backend
5. Monitor and optimize performance

For questions or issues, please refer to the main documentation or contact the development team.
